# 0010 Roles and who may do what

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

Stage 3 adds moderators and an owner. Build rules section 7: every server action checks who is asking and whether they are allowed; hiding a button is not a check. THREATS.md must answer a rogue moderator and a careless owner.

## Options

1. **Three fixed roles** (member, moderator, owner) and one table of rights in code.
2. **Custom roles with ticked rights.** More screens, more mistakes, not needed for a small site.
3. **Owner only, no moderators.** The stage table asks for moderator roles.

## Decision

Option 1. One function, `can(actor, action, target)`, in `src/lib/rights.js`, is the only place rights are decided. Every HTTP route and chat message handler calls it. A test walks every action with every role and expects the table below.

| Action | Member | Moderator | Owner |
| --- | --- | --- | --- |
| Chat, message, post, edit own things, report, block, delete own account | yes | yes | yes |
| Kick from a room they host | yes | yes | yes |
| See open reports and their evidence | no | yes, not reports about themselves | yes |
| Remove a post, clear a profile or away message, kick from any room | no | yes | yes |
| Suspend a member | no | up to 7 days, members only | any length, anyone but the last owner |
| Lift a suspension | no | ones a moderator set | any |
| See a member's email address | own only | own only | yes |
| Read the activity log | no | yes | yes |
| Make or remove moderators, remove a member's account | no | no | yes |
| Make another owner, step down as owner | no | no | yes; the last owner cannot step down or delete their account |

Further rules:

- Staff cannot act on themselves or on a report about themselves; an owner handles reports about moderators.
- Every staff action writes an activity log line in the same transaction as the action (who, what, to whom, which report). There is no way to edit or delete log lines in the site; they lapse after 180 days.
- Opening a report's evidence is itself logged.
- No role can browse held chat lines or instant messages (0008). Staff see them only inside a report someone filed.
- The first owner is set by the `OWNER_EMAIL` secret (0002). After that, roles change only through the site.

**Stage 2** has members and the owner only, with one owner power: remove a member's account. That is the "can be removed" half of rule 3 for screen names until stage 3 arrives.

## Consequences

- A moderator cannot see emails, raise their own role, hide their tracks or read private messages on request.
- The owner can do almost anything, and can also read the database through Cloudflare. We say that plainly to members instead of pretending otherwise.
- The 7-day cap for moderators is a default in code, not a setting, to keep the table simple.

## Revisit when

- Sites ask for board-specific moderators or helpers with fewer rights.
- A site has several owners who disagree; then owner actions may need a second owner's consent.
