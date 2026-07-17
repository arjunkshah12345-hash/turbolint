# OpenClaw Twitter Thread Writer Skill Prototype

Drafts copy only. It does not post to X.

```python
def build_thread_prompt(topic: str, tone: str, posts: int) -> str:
    posts = max(3, min(posts, 10))
    return f"""
Write a {posts}-post Twitter/X thread about: {topic}
Tone: {tone}
Rules:
- no fake stats
- no posting instructions
- each post under 260 characters
- include a strong hook, useful middle, and soft CTA
- return numbered posts only
"""

@skill.command("thread_generate")
async def generate_thread(topic: str, tone: str = "technical", posts: int = 7):
    if not topic.strip():
        raise ValueError("topic is required")
    draft = await llm.complete(build_thread_prompt(topic, tone, posts))
    return {"topic": topic, "tone": tone, "thread": draft}
```

Tests: empty topic errors, post count clamps to 3-10, and output never claims it posted.
