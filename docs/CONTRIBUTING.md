# Contributing to SentinelForge

## Adding a New Hardening Check

1. Create `agent/checks/<check_code>/manifest.yaml` and `agent/checks/<check_code>/check.py`.
2. Ensure `run(ctx)` is strictly **read-only** and never modifies system state.
3. Support `ctx.get("fs_root")` so tests can run against a mock filesystem.
4. Add unit tests in `tests/test_checks.py` covering both pass and fail cases.

## Code Style

- **Python**: Python 3.10+, type hints on public functions, no unnecessary side effects.
- **TypeScript / Next.js**: Strict TypeScript, App Router conventions, Tailwind CSS dark mode.
- **Paths**: Use forward slashes (`/`) for cross-OS compatibility.

## Pull Request Template

```markdown
## Summary
- What does this PR add or fix?

## Testing
- [ ] Unit tests pass (`pytest` / `tests/test_checks.py`)
- [ ] Web typecheck passes (`npm run typecheck`)
```
