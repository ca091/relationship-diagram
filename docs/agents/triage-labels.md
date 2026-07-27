# Triage Labels

Verified with `gh label list --limit 100` on 2026-07-27. The repository currently has GitHub's default labels:

| Label | Intended use |
| --- | --- |
| `bug` | Something is not working |
| `documentation` | Documentation improvement |
| `duplicate` | Existing issue or pull request already covers the report |
| `enhancement` | Feature or improvement request |
| `help wanted` | Maintainer wants implementation help |
| `good first issue` | Approachable contribution |
| `invalid` | Report is not actionable or does not apply |
| `question` | More information or discussion is needed |
| `wontfix` | Work will not be actioned |

## Canonical Agent Roles

Some generic engineering Skills refer to five canonical triage roles. Four of them are not configured as exact labels in this repository:

| Canonical role | Current repository handling |
| --- | --- |
| `needs-triage` | No exact label; leave for maintainer evaluation and explain the state in a comment |
| `needs-info` | Use `question` only when additional reporter information is genuinely required |
| `ready-for-agent` | `help wanted` is the closest available label, but does not promise agent readiness |
| `ready-for-human` | `help wanted` is the closest available label; the repository cannot distinguish it from agent-ready work |
| `wontfix` | Use `wontfix` |

Do not pretend the missing labels exist, and do not create them without explicit repository-administration approval. Run `gh label list` before mutation because labels are external state and may change independently of this file.
