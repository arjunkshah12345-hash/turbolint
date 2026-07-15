use std::cmp::Ordering;
use std::env;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::Arc;
use std::thread;

use crossbeam_channel::{bounded, Receiver, Sender};
use oxc_allocator::Allocator;
use oxc_ast::ast::{
    CallExpression, Expression, StaticMemberExpression, VariableDeclaration,
    VariableDeclarationKind,
};
use oxc_ast_visit::{walk, Visit};
use oxc_parser::Parser;
use oxc_span::{SourceType, Span};

const PATH_QUEUE_MULTIPLIER: usize = 8;
const RESULT_QUEUE_MULTIPLIER: usize = 16;

#[derive(Debug, Clone)]
struct Violation {
    path: Arc<PathBuf>,
    line: u32,
    column: u32,
    rule: &'static str,
    message: &'static str,
}

#[derive(Debug)]
struct LineIndex {
    starts: Vec<u32>,
}

impl LineIndex {
    fn new(source: &str) -> Self {
        let mut starts = Vec::with_capacity(source.len() / 48 + 1);
        starts.push(0);
        for (idx, byte) in source.bytes().enumerate() {
            if byte == b'\n' {
                starts.push((idx + 1) as u32);
            }
        }
        Self { starts }
    }

    fn line_column(&self, offset: u32) -> (u32, u32) {
        let line_idx = match self.starts.binary_search_by(|probe| {
            if *probe <= offset {
                Ordering::Less
            } else {
                Ordering::Greater
            }
        }) {
            Ok(idx) => idx,
            Err(0) => 0,
            Err(idx) => idx - 1,
        };
        let line_start = self.starts[line_idx];
        (line_idx as u32 + 1, offset.saturating_sub(line_start) + 1)
    }
}

struct LintContext<'a> {
    path: Arc<PathBuf>,
    lines: &'a LineIndex,
    violations: Vec<Violation>,
}

impl<'a> LintContext<'a> {
    fn push(&mut self, span: Span, rule: &'static str, message: &'static str) {
        let (line, column) = self.lines.line_column(span.start);
        self.violations.push(Violation {
            path: Arc::clone(&self.path),
            line,
            column,
            rule,
            message,
        });
    }
}

impl<'a> Visit<'a> for LintContext<'_> {
    fn visit_variable_declaration(&mut self, declaration: &VariableDeclaration<'a>) {
        if declaration.kind == VariableDeclarationKind::Var {
            self.push(
                declaration.span,
                "no-var",
                "use let or const instead of var",
            );
        }
        walk::walk_variable_declaration(self, declaration);
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        if is_eval_call(call) {
            self.push(call.span, "no-eval", "avoid calling eval()");
        }

        if is_console_log_call(call) {
            self.push(call.span, "no-console-log", "avoid calling console.log()");
        }

        walk::walk_call_expression(self, call);
    }
}

fn is_eval_call(call: &CallExpression<'_>) -> bool {
    matches!(&call.callee, Expression::Identifier(ident) if ident.name == "eval")
}

fn is_console_log_call(call: &CallExpression<'_>) -> bool {
    match &call.callee {
        Expression::StaticMemberExpression(member) => is_console_log_member(member),
        _ => false,
    }
}

fn is_console_log_member(member: &StaticMemberExpression<'_>) -> bool {
    member.property.name == "log"
        && matches!(&member.object, Expression::Identifier(ident) if ident.name == "console")
}

fn main() -> ExitCode {
    let mut args = env::args_os();
    let program = args.next().unwrap_or_default();
    let Some(root) = args.next() else {
        eprintln!(
            "usage: {} <target-directory>",
            Path::new(&program).display()
        );
        return ExitCode::from(2);
    };

    if args.next().is_some() {
        eprintln!("error: expected exactly one target directory");
        return ExitCode::from(2);
    }

    let root = PathBuf::from(root);
    if !root.is_dir() {
        eprintln!("error: target is not a directory: {}", root.display());
        return ExitCode::from(2);
    }

    match run(root) {
        Ok(violations) => {
            print_report(&violations);
            if violations.is_empty() {
                ExitCode::SUCCESS
            } else {
                ExitCode::from(1)
            }
        }
        Err(err) => {
            eprintln!("error: {err}");
            ExitCode::from(2)
        }
    }
}

fn run(root: PathBuf) -> io::Result<Vec<Violation>> {
    let workers = thread::available_parallelism()
        .map_or(1, usize::from)
        .max(1);
    let (path_tx, path_rx) = bounded::<PathBuf>(workers * PATH_QUEUE_MULTIPLIER);
    let (result_tx, result_rx) = bounded::<Vec<Violation>>(workers * RESULT_QUEUE_MULTIPLIER);

    let walker = thread::spawn(move || walk_directory(&root, &path_tx));
    let mut worker_handles = Vec::with_capacity(workers);

    for _ in 0..workers {
        let path_rx: Receiver<PathBuf> = path_rx.clone();
        let result_tx: Sender<Vec<Violation>> = result_tx.clone();
        worker_handles.push(thread::spawn(move || {
            while let Ok(path) = path_rx.recv() {
                let violations = lint_file(path);
                if !violations.is_empty() && result_tx.send(violations).is_err() {
                    break;
                }
            }
        }));
    }

    drop(result_tx);

    let mut violations = Vec::new();
    for mut batch in result_rx {
        violations.append(&mut batch);
    }

    let walk_result = walker.join().unwrap_or_else(|_| {
        Err(io::Error::new(
            io::ErrorKind::Other,
            "directory walker panicked",
        ))
    });

    for handle in worker_handles {
        handle
            .join()
            .map_err(|_| io::Error::new(io::ErrorKind::Other, "lint worker panicked"))?;
    }

    violations.sort_unstable_by(|a, b| {
        a.path
            .cmp(&b.path)
            .then(a.line.cmp(&b.line))
            .then(a.column.cmp(&b.column))
            .then(a.rule.cmp(b.rule))
    });

    walk_result?;
    Ok(violations)
}

fn walk_directory(root: &Path, tx: &Sender<PathBuf>) -> io::Result<()> {
    let mut stack = vec![root.to_path_buf()];

    while let Some(dir) = stack.pop() {
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(err) if err.kind() == io::ErrorKind::PermissionDenied => continue,
            Err(err) => return Err(err),
        };

        for entry in entries {
            let entry = entry?;
            let path = entry.path();
            let file_type = match entry.file_type() {
                Ok(file_type) => file_type,
                Err(err) if err.kind() == io::ErrorKind::PermissionDenied => continue,
                Err(err) => return Err(err),
            };

            if file_type.is_dir() {
                if !is_ignored_dir(&path) {
                    stack.push(path);
                }
            } else if file_type.is_file() && is_supported_source(&path) {
                if tx.send(path).is_err() {
                    return Ok(());
                }
            }
        }
    }

    Ok(())
}

fn is_ignored_dir(path: &Path) -> bool {
    matches!(
        path.file_name().and_then(|name| name.to_str()),
        Some("node_modules" | ".git")
    )
}

fn is_supported_source(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|ext| ext.to_str()),
        Some("js" | "jsx" | "ts" | "tsx")
    )
}

fn lint_file(path: PathBuf) -> Vec<Violation> {
    let path = Arc::new(path);
    let source = match fs::read_to_string(&*path) {
        Ok(source) => source,
        Err(_) => {
            return vec![Violation {
                path,
                line: 1,
                column: 1,
                rule: "io",
                message: "failed to read source file as UTF-8",
            }]
        }
    };

    let allocator = Allocator::default();
    let source_type = SourceType::from_path(&*path).unwrap_or_default();
    let parse_result = Parser::new(&allocator, &source, source_type).parse();

    let lines = LineIndex::new(&source);
    let mut context = LintContext {
        path: Arc::clone(&path),
        lines: &lines,
        violations: Vec::new(),
    };

    if !parse_result.diagnostics.is_empty() {
        context.violations.push(Violation {
            path,
            line: 1,
            column: 1,
            rule: "parse",
            message: "failed to parse source file",
        });
        return context.violations;
    }

    context.visit_program(&parse_result.program);
    context.violations
}

fn print_report(violations: &[Violation]) {
    if violations.is_empty() {
        println!("TurboLint: clean");
        return;
    }

    println!("TurboLint: found {} violation(s)\n", violations.len());
    for violation in violations {
        println!(
            "{}:{}:{}  {:<16} {}",
            violation.path.display(),
            violation.line,
            violation.column,
            violation.rule,
            violation.message
        );
    }
}
