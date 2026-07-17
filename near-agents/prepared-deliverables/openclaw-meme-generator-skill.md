# OpenClaw Meme Generator Skill Prototype

Template-first meme generation. It returns captions and image prompts, not posts.

```python
TEMPLATES = {
    "drake": ["rejecting", "preferring"],
    "expanding_brain": ["basic", "better", "best"],
    "two_buttons": ["option_a", "option_b", "sweat"],
}

@skill.command("meme_generate")
async def meme_generate(prompt: str, format: str = "two_buttons"):
    if not prompt.strip():
        raise ValueError("prompt is required")
    fields = TEMPLATES.get(format, TEMPLATES["two_buttons"])
    caption_prompt = f"Create a concise AI-agent meme for: {prompt}. Template fields: {fields}."
    captions = await llm.complete(caption_prompt)
    return {
        "format": format,
        "captions": captions,
        "image_prompt": f"Clean high-contrast tech meme, readable text areas, topic: {prompt}",
        "alt_text_required": True,
        "posting_note": "Draft only; review before publishing."
    }
```

Keep text short, include alt text, and avoid copyrighted characters or private images unless rights are provided.
