# Keep daily counts and no record of players

We want to know whether people revise, come back and bring friends. The usual way is to give everyone an ID and keep their history, but that would outlast the midnight reset. Airtight counts each day’s play while the game is still saved. The daily cleanup then keeps the counts and deletes everything they came from.

## Consequences

- Whatever isn’t counted before the cleanup is gone. A new question can only be answered for days that come after it.
- Once a day is cleaned up, nothing on the server connects its players to anyone who plays later. The browser keeps the date of its last score for 30 days, and a score counts as a return if that date is earlier than the game’s. The cookie holds no ID. It misses anyone who clears it, changes browser or stays away for longer.
- Within one day, a guest’s ID does connect a shared link to the friend’s own game. The cleanup deletes that connection too.
- Whoever plays before real players have the link is rehearsing. The first visit marks the whole day as one or the other, so changing the setting later can’t turn practice into evidence.
