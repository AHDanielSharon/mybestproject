# Socionet community relays

Run `npm install --legacy-peer-deps` at the repo root and then `npm run dev`. Open http://localhost:5173 in two separate browser profiles. A private window works for the second profile.

## Two-minute demo and smoke test

1. In the first window, start a Food relay called “Rescue the market surplus”. Set the area to “Town square”, explain the pickup plan, and add two lines of tasks, “Collect crates” and “Deliver to kitchen”.
2. Publish and open the new card under Created. Copy the relay link and open it in the private window.
3. Volunteer for the first task. After the next refresh (about six seconds), the first browser should see Taken. Release it and check it becomes available again.
4. Volunteer again, finish and post an update. The other participant should see the update and one completed task. Finish the remaining task from the other browser. Both should see All tasks complete.
5. Save the card, reload, then filter by Saved. Bookmarks and activity on examples stay local. Search includes task labels.

## Deployment limits

Both env files select the demo API. Use a same-origin /api reverse proxy with WebSocket upgrades or configure VITE_API_URL before building. A static frontend alone cannot serve shared data. Demo IDs are client controlled. Only use test data. No private information should go into relay notes. The demo API lacks authenticated ownership, moderation and abuse controls.

The board replays ordered events from the dedicated relay-v1 thread using existing actor methods. The first valid claim wins. The Motoko change binds relay authors to caller principals and requires a backend upgrade before use. Test with real Internet Identity before release. Move the shared log to dedicated, paginated storage before growing traffic. Firestore limits a single document to 1 MiB. Completion is self-reported.

Category images from Unsplash, downloaded at build preparation time and served locally

- https://images.unsplash.com/photo-1470770841072-f978cf4d019e
- https://images.unsplash.com/photo-1542838132-92c53300491e
- https://images.unsplash.com/photo-1481627834876-b7833e8f5570
- https://images.unsplash.com/photo-1501004318641-b39e6451bec6
