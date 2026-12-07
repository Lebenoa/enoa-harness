---
kind: upgrade-guide
description: "Notification preferences moved from the General group into their own settings navigation section; the item slot is now `settings.notifications.item`."
---

# Notifications moved to their own settings section

## Change

The notification preferences no longer occupy the Notifications group inside General Settings. They now render as their own settings navigation page (`通知` / Notifications), ordered right after General.

The General-group item slot changed with the move:

| Before | After |
|---|---|
| `settings.general.group.notifications.item` | `settings.notifications.item` |

Both are root-scoped list slots whose registrations receive no owner data: the parent section supplies nothing, and an entry passes `id`, `order`, `locale`, and an inject face exactly as before. The change is slot-name-only, so a registration that targeted the old slot stops rendering once the group disappears; there is no fallback rendering site.

## Migration

1. Re-register any plugin row that targeted `settings.general.group.notifications.item` on `settings.notifications.item`. Registration options, stored data, and the injected face are unchanged; only the slot name moves.

   ```ts
   ctx.slots.inject('settings.notifications.item', () => ctx.slots.register({
     name: 'settings.notifications.item', id: 'my-entry', order: 10, locale: 'my.ns',
   }, MyRow))
   ```

2. Row transitions are unaffected: the notifier, sound selection, and custom sound file all behave as before.