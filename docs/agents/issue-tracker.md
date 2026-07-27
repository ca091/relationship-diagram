# Issue Tracker: GitHub

Issues and PRDs for this repository live in GitHub Issues at `ca091/relationship-diagram`. Inside the clone, `gh` infers the repository from `origin`; outside it, pass `--repo ca091/relationship-diagram`.

## Read Before Mutating

Use read-only commands to resolve the exact issue or pull request before commenting, labelling, closing or editing it:

```bash
gh issue view <number> --comments
gh issue list --state open --json number,title,labels,assignees
gh pr view <number> --comments
gh pr diff <number>
```

GitHub issues and pull requests share one number space. For an ambiguous `#42`, try `gh pr view 42` and then `gh issue view 42`.

## Issue Operations

```bash
gh issue create --title "..." --body "..."
gh issue comment <number> --body "..."
gh issue edit <number> --add-label "..."
gh issue edit <number> --remove-label "..."
gh issue close <number> --comment "..."
```

Use a temporary body file or another shell-safe mechanism for long Markdown. Never expose tokens, environment secrets or private research material in an issue.

## Pull Requests

Pull requests are an implementation/review surface, not the primary PRD intake surface. Use Issues for new product requirements, then link the implementing pull request.

```bash
gh pr list --state open
gh pr comment <number> --body "..."
gh pr edit <number> --add-label "..."
gh pr close <number> --comment "..."
```

## Labels

As verified on 2026-07-27, the repository exposes GitHub's default labels rather than custom `needs-triage`, `needs-info`, `ready-for-agent` and `ready-for-human` labels. Always run `gh label list` again before applying a label and follow [triage-labels.md](triage-labels.md). Do not create or rename labels unless the user explicitly requests repository administration.

## Agent Workflows

When a Skill says “publish to the issue tracker,” create or update a GitHub Issue. When it says “fetch the relevant ticket,” read the issue body, comments, labels and assignees before acting.

For a multi-issue work map:

- mark the parent issue clearly in its title/body because no custom wayfinder labels currently exist;
- use GitHub sub-issues when available, otherwise link children with a task list;
- record `Part of #<map>` and `Blocked by: #<n>` in child bodies when native relations are unavailable;
- claim work with `gh issue edit <n> --add-assignee @me` only when assignment is authorized;
- close a resolved child with a result comment and update the parent checklist.
