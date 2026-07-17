use std::cmp::Ordering;
use std::env;
use std::ffi::OsStr;
use std::fs;
use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::{
    atomic::{AtomicUsize, Ordering as AtomicOrdering},
    Arc, Mutex,
};
use std::thread;
use std::time::Instant;

use crossbeam_channel::{bounded, Receiver, Sender};
use globset::{Glob, GlobSet, GlobSetBuilder};
use ignore::{DirEntry, WalkBuilder, WalkState};
use memmap2::MmapOptions;
use oxc_allocator::Allocator;
use oxc_ast::ast::{
    CallExpression, Comment, Expression, StaticMemberExpression, VariableDeclaration,
    VariableDeclarationKind,
};
use oxc_ast_visit::{walk, Visit};
use oxc_parser::Parser;
use oxc_span::{SourceType, Span};
use serde::{Deserialize, Serialize};

const PATH_QUEUE_MULTIPLIER: usize = 8;
const RESULT_QUEUE_MULTIPLIER: usize = 16;
const DEFAULT_CONFIG_FILE: &str = "turbolint.json";
const DEFAULT_IGNORE_FILE: &str = ".turbolintignore";

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
enum RuleId {
    NoEval,
    NoVar,
    NoConsoleLog,
}

impl RuleId {
    const ALL: [RuleId; 3] = [RuleId::NoEval, RuleId::NoVar, RuleId::NoConsoleLog];

    fn as_str(self) -> &'static str {
        match self {
            RuleId::NoEval => "no-eval",
            RuleId::NoVar => "no-var",
            RuleId::NoConsoleLog => "no-console-log",
        }
    }

    fn message(self) -> &'static str {
        match self {
            RuleId::NoEval => "avoid calling eval()",
            RuleId::NoVar => "use let or const instead of var",
            RuleId::NoConsoleLog => "avoid calling console.log()",
        }
    }

    fn index(self) -> usize {
        match self {
            RuleId::NoEval => 0,
            RuleId::NoVar => 1,
            RuleId::NoConsoleLog => 2,
        }
    }

    fn from_name(name: &str) -> Option<Self> {
        match name {
            "no-eval" => Some(RuleId::NoEval),
            "no-var" => Some(RuleId::NoVar),
            "no-console-log" => Some(RuleId::NoConsoleLog),
            _ => None,
        }
    }
}

#[derive(Debug, Clone)]
struct Violation {
    path: Arc<PathBuf>,
    line: u32,
    column: u32,
    rule: &'static str,
    message: String,
}

#[derive(Debug, Clone, Copy)]
struct TextEdit {
    start: u32,
    end: u32,
    replacement: &'static str,
}

#[derive(Debug)]
struct FileOutcome {
    violations: Vec<Violation>,
    fixed: bool,
}

#[derive(Debug, Default, Clone, Serialize)]
struct ScanStats {
    files: usize,
    violations: usize,
    fixed_files: usize,
    elapsed_ms: u128,
}

#[derive(Debug, Default, Clone, Copy)]
struct RuleSettings {
    no_eval: bool,
    no_var: bool,
    no_console_log: bool,
}

impl RuleSettings {
    fn enabled(self, rule: RuleId) -> bool {
        match rule {
            RuleId::NoEval => self.no_eval,
            RuleId::NoVar => self.no_var,
            RuleId::NoConsoleLog => self.no_console_log,
        }
    }
}

#[derive(Debug, Default, Deserialize)]
struct FileConfig {
    #[serde(default)]
    rules: FileRuleSettings,
    #[serde(default)]
    ignore: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct FileRuleSettings {
    #[serde(default = "default_true")]
    no_eval: bool,
    #[serde(default = "default_true")]
    no_var: bool,
    #[serde(default = "default_true")]
    no_console_log: bool,
}

impl Default for FileRuleSettings {
    fn default() -> Self {
        Self {
            no_eval: true,
            no_var: true,
            no_console_log: true,
        }
    }
}

fn default_true() -> bool {
    true
}

impl From<FileRuleSettings> for RuleSettings {
    fn from(settings: FileRuleSettings) -> Self {
        Self {
            no_eval: settings.no_eval,
            no_var: settings.no_var,
            no_console_log: settings.no_console_log,
        }
    }
}

#[derive(Debug, Default)]
struct Config {
    rules: RuleSettings,
    ignore_patterns: Vec<String>,
}

#[derive(Debug, Clone)]
struct Cli {
    root: PathBuf,
    config_path: Option<PathBuf>,
    ignore_path: Option<PathBuf>,
    json: bool,
    fix: bool,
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
        let line_idx = self.starts.partition_point(|&start| start <= offset);
        let line_idx = line_idx.saturating_sub(1);
        let line_start = self.starts[line_idx];
        (line_idx as u32 + 1, offset.saturating_sub(line_start) + 1)
    }

    fn line_count(&self) -> u32 {
        self.starts.len() as u32
    }
}

#[derive(Debug, Clone, Copy)]
struct LineRange {
    start: u32,
    end: u32,
}

#[derive(Debug, Default)]
struct SuppressionSet {
    all: Vec<LineRange>,
    rules: [Vec<LineRange>; 3],
}

impl SuppressionSet {
    fn is_suppressed(&self, rule: RuleId, line: u32) -> bool {
        self.contains(&self.all, line) || self.contains(&self.rules[rule.index()], line)
    }

    fn contains(&self, ranges: &[LineRange], line: u32) -> bool {
        if ranges.is_empty() {
            return false;
        }

        match ranges.binary_search_by(|range| {
            if line < range.start {
                Ordering::Greater
            } else if line > range.end {
                Ordering::Less
            } else {
                Ordering::Equal
            }
        }) {
            Ok(_) => true,
            Err(0) => false,
            Err(idx) => ranges[idx - 1].end >= line,
        }
    }
}

#[derive(Debug, Default)]
struct SuppressionBuilder {
    all_open: Vec<u32>,
    rule_open: [Vec<u32>; 3],
    all: Vec<LineRange>,
    rules: [Vec<LineRange>; 3],
}

impl SuppressionBuilder {
    fn disable_line(&mut self, line: u32, rule: Option<RuleId>) {
        self.push_range(line, line, rule);
    }

    fn disable_next_line(&mut self, line: u32, rule: Option<RuleId>) {
        self.push_range(line.saturating_add(1), line.saturating_add(1), rule);
    }

    fn disable_from_line(&mut self, line: u32, rule: Option<RuleId>) {
        let start = line.saturating_add(1);
        match rule {
            Some(rule) => self.rule_open[rule.index()].push(start),
            None => self.all_open.push(start),
        }
    }

    fn enable_from_line(&mut self, line: u32, rule: Option<RuleId>, max_line: u32) {
        let end = line.min(max_line);
        match rule {
            Some(rule) => {
                if let Some(start) = self.rule_open[rule.index()].pop() {
                    self.push_range(start, end, Some(rule));
                }
            }
            None => {
                if let Some(start) = self.all_open.pop() {
                    self.push_range(start, end, None);
                }
            }
        }
    }

    fn finalize(mut self, max_line: u32) -> SuppressionSet {
        for start in self.all_open.drain(..) {
            self.all.push(LineRange {
                start,
                end: max_line,
            });
        }
        for rule in RuleId::ALL {
            for start in self.rule_open[rule.index()].drain(..) {
                self.rules[rule.index()].push(LineRange {
                    start,
                    end: max_line,
                });
            }
        }

        merge_ranges(&mut self.all);
        for rule in RuleId::ALL {
            merge_ranges(&mut self.rules[rule.index()]);
        }

        SuppressionSet {
            all: self.all,
            rules: self.rules,
        }
    }

    fn push_range(&mut self, start: u32, end: u32, rule: Option<RuleId>) {
        let range = LineRange { start, end };
        match rule {
            Some(rule) => self.rules[rule.index()].push(range),
            None => self.all.push(range),
        }
    }
}

#[derive(Debug, Clone, Copy)]
enum DirectiveKind {
    DisableLine,
    DisableNextLine,
    Disable,
    Enable,
}

fn main() -> ExitCode {
    let cli = match parse_cli() {
        Ok(Some(cli)) => cli,
        Ok(None) => return ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("{err}");
            return ExitCode::from(2);
        }
    };

    if !cli.root.is_dir() {
        eprintln!("error: target is not a directory: {}", cli.root.display());
        return ExitCode::from(2);
    }

    match run(cli) {
        Ok(report) => {
            print_report(&report);
            if report.violations.is_empty() {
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

fn parse_cli() -> Result<Option<Cli>, String> {
    let mut args = env::args_os();
    let program = args.next().unwrap_or_default();
    let mut root = None;
    let mut config_path = None;
    let mut ignore_path = None;
    let mut json = false;
    let mut fix = false;

    while let Some(arg) = args.next() {
        match arg.to_str() {
            Some("-h") | Some("--help") => {
                print_usage(&program);
                return Ok(None);
            }
            Some("--config") => {
                let value = args
                    .next()
                    .ok_or_else(|| "error: --config requires a path".to_string())?;
                config_path = Some(PathBuf::from(value));
            }
            Some("--ignore-file") => {
                let value = args
                    .next()
                    .ok_or_else(|| "error: --ignore-file requires a path".to_string())?;
                ignore_path = Some(PathBuf::from(value));
            }
            Some("--json") => {
                json = true;
            }
            Some("--fix") => {
                fix = true;
            }
            Some(flag) if flag.starts_with('-') => {
                return Err(format!("error: unknown flag {flag}"));
            }
            _ => {
                if root.is_some() {
                    return Err("error: expected exactly one target directory".to_string());
                }
                root = Some(PathBuf::from(arg));
            }
        }
    }

    let Some(root) = root else {
        print_usage(&program);
        return Ok(None);
    };

    Ok(Some(Cli {
        root,
        config_path,
        ignore_path,
        json,
        fix,
    }))
}

fn print_usage(program: &OsStr) {
    eprintln!(
        "usage: {} [--config PATH] [--ignore-file PATH] [--json] [--fix] <target-directory>\n\npaid config review: https://turbolint.ideatr.dev/config-review/",
        Path::new(program).display()
    );
}

#[derive(Debug)]
struct Report {
    violations: Vec<Violation>,
    stats: ScanStats,
    json: bool,
}

fn run(cli: Cli) -> io::Result<Report> {
    let config = load_config(
        &cli.root,
        cli.config_path.as_deref(),
        cli.ignore_path.as_deref(),
    )?;
    let started = Instant::now();
    let workers = thread::available_parallelism()
        .map_or(1, usize::from)
        .max(1);
    let (path_tx, path_rx) = bounded::<PathBuf>(workers * PATH_QUEUE_MULTIPLIER);
    let (result_tx, result_rx) = bounded::<FileOutcome>(workers * RESULT_QUEUE_MULTIPLIER);

    let config_for_walk = config_ignore_matcher(&cli.root, &config.ignore_patterns)?;
    let root_for_walk = cli.root.clone();
    let walker = thread::spawn(move || walk_directory(&root_for_walk, &config_for_walk, &path_tx));
    let mut worker_handles = Vec::with_capacity(workers);

    let config = Arc::new(config);
    for _ in 0..workers {
        let path_rx: Receiver<PathBuf> = path_rx.clone();
        let result_tx: Sender<FileOutcome> = result_tx.clone();
        let config = Arc::clone(&config);
        let fix = cli.fix;
        worker_handles.push(thread::spawn(move || {
            while let Ok(path) = path_rx.recv() {
                let result = lint_file(&path, &config, fix);
                if (!result.violations.is_empty() || result.fixed)
                    && result_tx.send(result).is_err()
                {
                    break;
                }
            }
        }));
    }

    drop(result_tx);

    let mut violations = Vec::new();
    let mut fixed_files = 0usize;
    for mut batch in result_rx {
        if batch.fixed {
            fixed_files += 1;
        }
        violations.append(&mut batch.violations);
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

    let files_scanned = walk_result?;
    let stats = ScanStats {
        files: files_scanned,
        violations: violations.len(),
        fixed_files,
        elapsed_ms: started.elapsed().as_millis(),
    };

    Ok(Report {
        violations,
        stats,
        json: cli.json,
    })
}

fn load_config(
    root: &Path,
    config_path: Option<&Path>,
    ignore_path: Option<&Path>,
) -> io::Result<Config> {
    let mut config = Config {
        rules: RuleSettings {
            no_eval: true,
            no_var: true,
            no_console_log: true,
        },
        ignore_patterns: vec!["node_modules/**".to_string(), ".git/**".to_string()],
    };

    let config_file = config_path
        .map(PathBuf::from)
        .unwrap_or_else(|| root.join(DEFAULT_CONFIG_FILE));
    if config_file.is_file() {
        let contents = fs::read_to_string(&config_file)?;
        let file_config: FileConfig = serde_json::from_str(&contents).map_err(|err| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("failed to parse {}: {err}", config_file.display()),
            )
        })?;
        config.rules = file_config.rules.into();
        config.ignore_patterns.extend(file_config.ignore);
    }

    let ignore_file = ignore_path
        .map(PathBuf::from)
        .unwrap_or_else(|| root.join(DEFAULT_IGNORE_FILE));
    if ignore_file.is_file() {
        let contents = fs::read_to_string(&ignore_file)?;
        config.ignore_patterns.extend(parse_ignore_file(&contents));
    }

    Ok(config)
}

fn parse_ignore_file(contents: &str) -> Vec<String> {
    let mut patterns = Vec::new();
    for line in contents.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        patterns.push(trimmed.to_string());
    }
    patterns
}

fn config_ignore_matcher(root: &Path, patterns: &[String]) -> io::Result<IgnoreMatcher> {
    let mut builder = GlobSetBuilder::new();
    for pattern in patterns {
        add_ignore_pattern(&mut builder, pattern)?;
    }
    let matcher = if patterns.is_empty() {
        None
    } else {
        Some(builder.build().map_err(|err| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!(
                    "failed to compile ignore patterns for {}: {err}",
                    root.display()
                ),
            )
        })?)
    };
    Ok(IgnoreMatcher { matcher })
}

fn add_ignore_pattern(builder: &mut GlobSetBuilder, pattern: &str) -> io::Result<()> {
    let trimmed = pattern
        .trim()
        .trim_start_matches("./")
        .trim_end_matches('/');
    if trimmed.is_empty() {
        return Ok(());
    }

    add_glob(builder, trimmed)?;
    if !trimmed.contains('/') {
        add_glob(builder, &format!("**/{trimmed}"))?;
        add_glob(builder, &format!("**/{trimmed}/**"))?;
    }
    Ok(())
}

fn add_glob(builder: &mut GlobSetBuilder, pattern: &str) -> io::Result<()> {
    let glob = Glob::new(pattern).map_err(|err| {
        io::Error::new(
            io::ErrorKind::InvalidData,
            format!("invalid ignore glob {pattern:?}: {err}"),
        )
    })?;
    builder.add(glob);
    Ok(())
}

#[derive(Clone)]
struct IgnoreMatcher {
    matcher: Option<GlobSet>,
}

impl IgnoreMatcher {
    fn is_ignored(&self, root: &Path, path: &Path, _is_dir: bool) -> bool {
        if is_ignored_builtin(path) {
            return true;
        }

        let Some(matcher) = &self.matcher else {
            return false;
        };

        let relative = path.strip_prefix(root).unwrap_or(path);
        matcher.is_match(relative)
    }
}

fn walk_directory(root: &Path, ignore: &IgnoreMatcher, tx: &Sender<PathBuf>) -> io::Result<usize> {
    let files_scanned = Arc::new(AtomicUsize::new(0));
    let walker_error = Arc::new(Mutex::new(None::<io::Error>));
    let root = root.to_path_buf();
    let ignore = Arc::new(ignore.clone());
    let tx = tx.clone();

    let mut builder = WalkBuilder::new(&root);
    builder.hidden(false);
    builder.git_ignore(false);
    builder.git_global(false);
    builder.git_exclude(false);
    builder.follow_links(false);
    let parallel = builder.build_parallel();

    parallel.run(|| {
        let tx = tx.clone();
        let root = root.clone();
        let ignore = Arc::clone(&ignore);
        let files_scanned = Arc::clone(&files_scanned);
        let walker_error = Arc::clone(&walker_error);

        Box::new(move |result| match result {
            Ok(entry) => handle_walk_entry(&root, &ignore, &tx, &files_scanned, entry),
            Err(err) => {
                let mut slot = walker_error.lock().expect("walker error mutex poisoned");
                if slot.is_none() {
                    *slot = Some(io::Error::new(io::ErrorKind::Other, err.to_string()));
                }
                WalkState::Quit
            }
        })
    });

    if let Some(err) = walker_error
        .lock()
        .expect("walker error mutex poisoned")
        .take()
    {
        return Err(err);
    }

    Ok(files_scanned.load(AtomicOrdering::Relaxed))
}

fn handle_walk_entry(
    root: &Path,
    ignore: &IgnoreMatcher,
    tx: &Sender<PathBuf>,
    files_scanned: &Arc<AtomicUsize>,
    entry: DirEntry,
) -> WalkState {
    let path = entry.path();
    let file_type = match entry.file_type() {
        Some(file_type) => file_type,
        None => return WalkState::Continue,
    };

    if ignore.is_ignored(root, path, file_type.is_dir()) {
        return if file_type.is_dir() {
            WalkState::Skip
        } else {
            WalkState::Continue
        };
    }

    if file_type.is_file() && is_supported_source(path) {
        files_scanned.fetch_add(1, AtomicOrdering::Relaxed);
        if tx.send(path.to_path_buf()).is_err() {
            return WalkState::Quit;
        }
    }

    WalkState::Continue
}

fn is_ignored_builtin(path: &Path) -> bool {
    path.components().any(|component| {
        matches!(
            component.as_os_str().to_str(),
            Some("node_modules" | ".git")
        )
    })
}

fn is_supported_source(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|ext| ext.to_str()),
        Some("js" | "jsx" | "ts" | "tsx")
    )
}

fn lint_file(path: &Path, config: &Config, fix: bool) -> FileOutcome {
    let path = Arc::new(path.to_path_buf());
    let file = match File::open(&*path) {
        Ok(file) => file,
        Err(_) => {
            return FileOutcome {
                violations: vec![Violation {
                    path,
                    line: 1,
                    column: 1,
                    rule: "io",
                    message: "failed to open source file".to_string(),
                }],
                fixed: false,
            };
        }
    };

    let mmap = match unsafe { MmapOptions::new().map(&file) } {
        Ok(mmap) => mmap,
        Err(_) => {
            return FileOutcome {
                violations: vec![Violation {
                    path,
                    line: 1,
                    column: 1,
                    rule: "io",
                    message: "failed to memory-map source file".to_string(),
                }],
                fixed: false,
            };
        }
    };

    let source = match std::str::from_utf8(&mmap) {
        Ok(source) => source,
        Err(_) => {
            return FileOutcome {
                violations: vec![Violation {
                    path,
                    line: 1,
                    column: 1,
                    rule: "io",
                    message: "failed to read source file as UTF-8".to_string(),
                }],
                fixed: false,
            };
        }
    };

    let allocator = Allocator::default();
    let source_type = SourceType::from_path(&*path).unwrap_or_default();
    let parse_result = Parser::new(&allocator, &source, source_type).parse();
    let lines = LineIndex::new(&source);

    if !parse_result.diagnostics.is_empty() {
        return FileOutcome {
            violations: parse_diagnostics(&path, &lines, &parse_result.diagnostics),
            fixed: false,
        };
    }

    let suppressions = build_suppressions(
        &source,
        &lines,
        &parse_result.program.comments,
        lines.line_count(),
    );
    let mut context = LintContext {
        path: Arc::clone(&path),
        lines: &lines,
        suppressions: &suppressions,
        rules: config.rules,
        fix,
        edits: Vec::new(),
        violations: Vec::new(),
    };

    context.visit_program(&parse_result.program);

    let fixed = if fix && !context.edits.is_empty() {
        apply_text_edits(&path, &source, &context.edits).is_ok()
    } else {
        false
    };

    FileOutcome {
        violations: context.violations,
        fixed,
    }
}

fn parse_diagnostics(
    path: &Arc<PathBuf>,
    lines: &LineIndex,
    diagnostics: &[oxc_diagnostics::OxcDiagnostic],
) -> Vec<Violation> {
    let mut violations = Vec::new();

    for diagnostic in diagnostics.iter() {
        let labels = &diagnostic.labels;
        let (line, column) = labels
            .as_slice()
            .iter()
            .find(|label| label.primary())
            .or_else(|| labels.as_slice().first())
            .map(|label| lines.line_column(label.offset()))
            .unwrap_or((1, 1));

        violations.push(Violation {
            path: Arc::clone(path),
            line,
            column,
            rule: "parse",
            message: diagnostic.message.to_string(),
        });
    }

    violations
}

struct LintContext<'a> {
    path: Arc<PathBuf>,
    lines: &'a LineIndex,
    suppressions: &'a SuppressionSet,
    rules: RuleSettings,
    fix: bool,
    edits: Vec<TextEdit>,
    violations: Vec<Violation>,
}

impl<'a> LintContext<'a> {
    fn push(&mut self, span: Span, rule: RuleId) {
        if !self.rules.enabled(rule) {
            return;
        }
        let (line, column) = self.lines.line_column(span.start);
        if self.suppressions.is_suppressed(rule, line) {
            return;
        }
        self.violations.push(Violation {
            path: Arc::clone(&self.path),
            line,
            column,
            rule: rule.as_str(),
            message: rule.message().to_string(),
        });
    }

    fn add_var_fix(&mut self, span: Span) {
        if self.fix {
            self.edits.push(TextEdit {
                start: span.start,
                end: span.start.saturating_add(3),
                replacement: "let",
            });
        } else {
            self.push(span, RuleId::NoVar);
        }
    }
}

impl<'a> Visit<'a> for LintContext<'_> {
    fn visit_variable_declaration(&mut self, declaration: &VariableDeclaration<'a>) {
        if declaration.kind == VariableDeclarationKind::Var {
            self.add_var_fix(declaration.span);
        }
        walk::walk_variable_declaration(self, declaration);
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        if is_eval_call(call) {
            self.push(call.span, RuleId::NoEval);
        }

        if is_console_log_call(call) {
            self.push(call.span, RuleId::NoConsoleLog);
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

fn build_suppressions(
    source: &str,
    lines: &LineIndex,
    comments: &[Comment],
    max_line: u32,
) -> SuppressionSet {
    let mut builder = SuppressionBuilder::default();

    for comment in comments {
        let line = lines.line_column(comment.span.start).0;
        for directive in directives_for_comment(source, comment) {
            match directive {
                Directive {
                    kind: DirectiveKind::DisableLine,
                    rule,
                } => builder.disable_line(line, rule),
                Directive {
                    kind: DirectiveKind::DisableNextLine,
                    rule,
                } => builder.disable_next_line(line, rule),
                Directive {
                    kind: DirectiveKind::Disable,
                    rule,
                } => builder.disable_from_line(line, rule),
                Directive {
                    kind: DirectiveKind::Enable,
                    rule,
                } => builder.enable_from_line(line, rule, max_line),
            }
        }
    }

    builder.finalize(max_line)
}

#[derive(Debug, Clone, Copy)]
struct Directive {
    kind: DirectiveKind,
    rule: Option<RuleId>,
}

fn directives_for_comment(source: &str, comment: &Comment) -> Vec<Directive> {
    let content = comment.content_span().source_text(source);
    let mut directives = Vec::new();

    for line in content.lines() {
        let trimmed = line.trim().trim_start_matches('*').trim();
        if !trimmed.starts_with("turbolint-") {
            continue;
        }

        if let Some(rest) = trimmed.strip_prefix("turbolint-disable-next-line") {
            directives.extend(parse_rule_targets(rest).into_iter().map(|rule| Directive {
                kind: DirectiveKind::DisableNextLine,
                rule,
            }));
        } else if let Some(rest) = trimmed.strip_prefix("turbolint-disable-line") {
            directives.extend(parse_rule_targets(rest).into_iter().map(|rule| Directive {
                kind: DirectiveKind::DisableLine,
                rule,
            }));
        } else if let Some(rest) = trimmed.strip_prefix("turbolint-disable") {
            directives.extend(parse_rule_targets(rest).into_iter().map(|rule| Directive {
                kind: DirectiveKind::Disable,
                rule,
            }));
        } else if let Some(rest) = trimmed.strip_prefix("turbolint-enable") {
            directives.extend(parse_rule_targets(rest).into_iter().map(|rule| Directive {
                kind: DirectiveKind::Enable,
                rule,
            }));
        }
    }

    directives
}

fn parse_rule_targets(rest: &str) -> Vec<Option<RuleId>> {
    let targets = rest
        .split(|c: char| c == ',' || c.is_whitespace())
        .map(str::trim)
        .filter(|target| !target.is_empty())
        .collect::<Vec<_>>();

    if targets.is_empty() || targets.iter().any(|target| *target == "all") {
        return vec![None];
    }

    targets
        .into_iter()
        .filter_map(RuleId::from_name)
        .map(Some)
        .collect()
}

fn apply_text_edits(path: &Path, source: &str, edits: &[TextEdit]) -> io::Result<()> {
    if edits.is_empty() {
        return Ok(());
    }

    let mut output = source.to_owned();
    let mut edits = edits.to_vec();
    edits.sort_unstable_by(|a, b| b.start.cmp(&a.start).then(b.end.cmp(&a.end)));

    for edit in edits {
        output.replace_range(edit.start as usize..edit.end as usize, edit.replacement);
    }

    fs::write(path, output)
}

fn merge_ranges(ranges: &mut Vec<LineRange>) {
    if ranges.len() <= 1 {
        return;
    }

    ranges.sort_unstable_by_key(|range| range.start);
    let mut write = 0usize;
    for read in 1..ranges.len() {
        let current = ranges[read];
        let last = &mut ranges[write];
        if current.start <= last.end.saturating_add(1) {
            last.end = last.end.max(current.end);
        } else {
            write += 1;
            ranges[write] = current;
        }
    }
    ranges.truncate(write + 1);
}

fn print_report(report: &Report) {
    if report.json {
        print_json_report(report);
        return;
    }

    if report.violations.is_empty() {
        println!(
            "TurboLint: clean - {} files scanned, {} fix(es) applied in {} ms",
            report.stats.files, report.stats.fixed_files, report.stats.elapsed_ms
        );
        return;
    }

    println!(
        "TurboLint: found {} violation(s) in {} files, {} fix(es) applied ({} ms)\n",
        report.stats.violations,
        report.stats.files,
        report.stats.fixed_files,
        report.stats.elapsed_ms
    );
    for violation in &report.violations {
        println!(
            "{}:{}:{}  {:<16} {}",
            violation.path.display(),
            violation.line,
            violation.column,
            violation.rule,
            violation.message
        );
    }

    println!(
        "\nTurboLint summary: {} file(s), {} issue(s), {} fix(es), {} ms",
        report.stats.files,
        report.stats.violations,
        report.stats.fixed_files,
        report.stats.elapsed_ms
    );
}

fn print_json_report(report: &Report) {
    #[derive(Serialize)]
    struct JsonViolation {
        file: String,
        line: u32,
        column: u32,
        rule: &'static str,
        message: String,
    }

    #[derive(Serialize)]
    struct JsonReport<'a> {
        clean: bool,
        files_scanned: usize,
        violations: &'a [JsonViolation],
        stats: &'a ScanStats,
    }

    let json_violations: Vec<JsonViolation> = report
        .violations
        .iter()
        .map(|violation| JsonViolation {
            file: violation.path.display().to_string(),
            line: violation.line,
            column: violation.column,
            rule: violation.rule,
            message: violation.message.clone(),
        })
        .collect();

    let output = JsonReport {
        clean: report.violations.is_empty(),
        files_scanned: report.stats.files,
        violations: &json_violations,
        stats: &report.stats,
    };

    println!(
        "{}",
        serde_json::to_string_pretty(&output)
            .unwrap_or_else(|err| format!("{{\"error\":\"failed to serialize report: {}\"}}", err))
    );
}
