# Security policy

AI Poker Player is a teaching project: a static web page, a deterministic poker engine and offline Python
training code. It has no server, no accounts and no user data. A play-money game runs entirely in the player's
browser.

## Report a problem

Please report a security problem **privately**, not in a public issue:

1. Open the [Security tab](https://github.com/GitMamu/ai-poker-player/security) of this repository.
2. Choose **Report a vulnerability** and describe what you found and how to repeat it.

You can expect an answer within a week. This is a student project, so there is no bug bounty.

## What counts

- Code that runs in a player's browser from untrusted input (a shared replay link, an imported replay file, text
  from the language model).
- A secret, key or personal detail in the repository, its history, or one of the Hugging Face repositories.
- A weakness in the site's security headers (`vercel.json`).

Not covered: the poker strength of the bots, and the language model saying something odd at the table.

## Keeping it safe

- No secrets in commits: keys live in a `.env` file that is listed in `.gitignore`.
- `gitleaks detect` runs before anything is published, and GitHub secret scanning with push protection is on.
- A key that was ever committed is treated as leaked: revoke and replace it.
