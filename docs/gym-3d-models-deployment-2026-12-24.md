# Gym designer: 3D models and project tracking — deployment 2026-12-24

- Realistic 3D models for all 98 equipment types. Commit: `2eba824`
- Project progress tracking per design. Commit: `e7e9f9c`. It was already live from an uncommitted tree since 2026-12-23 23:44 Bangkok (Worker `e079225a-da8f-47c2-b90d-f66b1539ddc6`, no record at the time). Rebuilding those files on `c11725f` gave the same bundle names as the live site.
- No migration in this deployment: `0072_gym_projects.sql` was already applied to production D1.
- Built and deployed from a clean checkout of `e7e9f9c`; type check, lint and 317 tests passed.
- Worker version: `bb158bdb-2683-4bba-9a46-3e7884a790c3`
- Checked: site returned 200, live bundle and 3D chunk identical to the build, project tracking present in the bundle, API without login returns 401.
- Not checked: production was not logged into / clicked through.
