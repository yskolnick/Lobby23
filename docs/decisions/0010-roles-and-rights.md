# 0010 Roles and who may do what

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the spec check).

## Context

Stage 3 adds moderators. Build rules section 7: every server action checks who is asking and whether they are allowed. THREATS.md must answer a rogue moderator and a careless owner. Rule 3 needs every kind of stored member text to have a way to be reported and removed.

## Options

1. **Three fixed roles** (member, moderator, owner) and one table of rights in code.
2. Custom roles with ticked rights. More screens, more mistakes.
3. Owner only. The stage table asks for moderators.

## Decision

Option 1. One function, `can(actor, action, target)`, in `src/lib/rights.js`, is the only place rights are decided. **It is created in stage 1** with today's actions and grows each stage. Every route and chat handler calls it. A test walks every action with every role and expects this table.

| Action | Member | Moderator | Owner | From stage |
| --- | --- | --- | --- | --- |
| Chat, message, report, delete own account | yes | yes | yes | 2 |
| Kick from a room they host | yes | yes | yes | 2 |
| See reports and their evidence | no | yes, except reports about staff | yes | 2 (owner), 3 |
| **Close a room** (everyone is moved out; its name and topic are gone) | no | yes | yes | 2 (owner), 3 |
| Remove a member's account | no | no | yes | 2 |
| Kick from any room; clear an away message or profile; remove a post; **remove a topic and its title** | no | yes | yes | 3 to 6 |
| Suspend a member | no | up to 7 days, members only | any length; not the last owner | 3 |
| Lift a suspension | no | ones a moderator set | any | 3 |
| See a member's email address | own | own | yes | 2 |
| See a member's join date and who invited them | own | yes | yes | 3 |
| Read the activity log | no | yes, except lines about staff | yes | 3 |
| Make or remove moderators | no | no | yes | 3 |
| Make another owner, step down | no | no | yes; not the last owner | 3 |
| Lift an automatic 24-hour time-out | no | yes | yes | 2 (owner), 3 |
| Claim ownership with the setup code (0002) | yes | yes | n/a | 2 |

Further rules:

- **Staff cannot be kicked or timed out.** Report-votes and host kicks have no effect on a moderator or owner, in any room. So no group of members can lock out the only owner. Staff who misbehave are dealt with by an owner.
- **The automatic rules** (kept from today): three members' votes in a room kick someone from that room for 15 minutes; three kicks in 24 hours bring a 24-hour **time-out** from the whole site. In stage 2 the time-out is its own row with an end time (DATA.md), and an owner can lift it. From stage 3 it is a logged 24-hour suspension set by "the site", which any staff member can lift.
- Staff cannot act on themselves. Reports about staff are seen and handled by owners only; the reported moderator cannot see the report or the log lines about it. A report about the **only** owner can be handled by nobody: it closes itself after 90 days, and the reporter's remedy is the site's contact address. The owner guide says so.
- Every staff action writes a log line in the same transaction as the action. Log lines cannot be edited or deleted in the site; they lapse after 180 days. Opening a report's evidence is logged.
- No role can browse held chat or instant messages (0008).
- The one-time setup code is the only thing outside the site that grants a role (0002). No email does.
- `rights.js` and the list of capped actions (0011) are extended by the first server task of each stage, which PLAN.md names. Every action that writes, including votes, kicks, staff actions and removing one's own posts, has a daily cap.
- When an owner removes someone's account, their board posts stay as "former member" unless the owner chooses to delete them too. A member deleting their own account makes that choice themselves (Gate 1 decision 6a).

**Stage 2** has members and owners only. The owner can see a plain list of reports about screen names and room names, close a room, and remove a member. That gives stored names a report and removal path from stage 2 (room names exist today and in stage 1 without one). In stage 2 there are no suspensions yet: a removed member can rejoin at once on an open site, or with a new invite; stage 3 closes that.

## Consequences

- A moderator cannot see emails, raise their own role, hide their tracks, learn that they were reported, or read private messages.
- The owner can do almost anything and can also reach the database through Cloudflare. Members are told.

## Revisit when

- Sites ask for board-specific moderators.
- A site has several owners who disagree.
