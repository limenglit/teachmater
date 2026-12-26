# Independent chair student details
- [x] Show the whole occupied region in closeup with proportional chairs and readable zoom-aware labels.
- [x] Add full-name regional details with current-seat highlighting. 29 tests and build passed; simulated 390px left/right/rear, 493px and desktop scans verified whole-region closeup, full/long names, empty seats, self highlighting, saved coordinates, zoom/reset and overview. English scan and existing round/square/custom table touch-pinch/drag regressions passed. Physical phones and live sessions not exercised.

# Smart classroom overview-first correction
- [x] Restore proportional furniture and overview-first entry; preserve manual zoom and same-table details.
- [x] 29 tests and build passed; simulated round/square/custom/chair scan flows at 390px, 493px and desktop verified overview → closeup → overview, same-table names, wheel reset, touch pinch and drag. Physical phones and live sessions not exercised.

# Mobile smart classroom readability
- [x] Fit labels (dense/long labels use seat numbers with full names in details) and add same-table detail/roster without altering saved coordinates. Furniture enlargement and initial focus are superseded by the overview-first correction above.
- [x] Regenerated six-language student dictionaries and legacy-phone styles. 26 tests and build passed; 390px round/square/custom/independent-chair browser checks passed for focus/overview/refocus, label bounds, saved-chair position and 493px recenter. Simulated sessions only; physical phones and live sessions not exercised.

# Independent chair grid alignment
- [x] Add per-region rows/columns, aligned placement, reset and snapshot compatibility; reject shrinking occupied chairs and regions exceeding 100 chairs.
- [x] Verify grid logic, student saved-coordinate navigation, real-page three-region alignment, manual adjustment/reset, local history and reload recovery, and 493px controls. Browser uses local test names; live Cloud check-in sessions and physical phones not exercised.

# Smart classroom chair positioning
- [x] Drag independent chairs by their backrest (or keyboard arrows), preserve positions in snapshots/history and navigate students to saved coordinates without “加座” labels; occupant swapping remains separate.
- [x] 29 focused tests and build passed; real browser pointer drag, reload and local history restore passed; 390px student check-in with simulated responses verified saved-position highlighting and navigation endpoint without runtime errors. Real phone hardware and new live Cloud sessions were not exercised.

# Board ↔ class binding
- [x] Picking a class in the board roster dialog saves the roster and the class id together (set_board_roster); sidebar lists are matched to a class on the server or left unbound.
- [x] Older roster-linked boards without a class id are recognised when the owner adds an off-roster student (≥80% of board names in the class, ≥half of the class covered, single best match), then synced to the class library.
- [x] Real temporary-data checks covered legacy recognition, no-match, foreign class and guest calls; temporary rows deleted. Signed-in browser with stubbed responses verified link → add → class count 2→3. 20 focused tests and build passed.

# Board: off-roster students join by name
- [x] Student page: real-name prompt, direct join from an unmatched search, prominent manual-entry button, share notice after submit.
- [x] Teacher board tags off-roster authors on roster-linked boards; approved and pending cards offer one-click addition with normalized deduplication, save locking, success feedback and immediate tag removal.
- [x] Adding an author now atomically writes the owned class library and existing roster-linked boards in that class; unlinked empty-roster boards stay unchanged, and guests cannot write the class library.
- [x] 20 focused tests and build passed. Real temporary-data checks verified class/board synchronization, deduplication, permission boundaries and empty-roster preservation; all temporary rows were deleted. Signed-in browser with stubbed responses verified the current and other same-class board both clear the off-roster tag without runtime errors; keyboard activation was used because the existing sidebar intercepts pointer clicks.

# Official user guide
- [x] Add a semantic-token HTML promotional poster before the manual, with four feature cards, official-site QR and workspace/manual actions.
- [x] Browser verified poster-first order, QR display, desktop/mobile layouts, workspace navigation and manual jump without runtime errors; build passed.
- [x] Add a public Chinese official guide with a chapter directory and verified classroom workflows.
- [x] Place the homepage entry between Settings and Language selection without loading guide text into the homepage.
- [x] Build check passed; browser verified entry order, desktop/mobile chapter navigation, return to workspace and direct reload without runtime errors.

# Seat history class linking and cloud recovery
- [x] Tag saves from all seven seating scenes with the active class; provide per-page filtering, class badges and an all-classes toggle.
- [x] Merge instead of overwriting local/cloud histories, incrementally backfill on scene visits/sign-in, deduplicate concurrent syncs and keep local quota failures from blocking cloud saves.
- [x] Restore the tagged class roster before sanitizing non-classroom seats; abort recovery when roster loading fails and report local-only versus fully-failed saves accurately.
- [x] Passed 36 focused tests and typecheck. Signed-in browser verified cloud tags/save/delete in every scene, local-only backfill, class filtering, roster-preserving restore and cloud save with storage full; signed-out warning verified. All temporary cloud rows were deleted and no runtime errors remained.

# Smart classroom independent extra chairs
- [x] Add configurable left/right/rear independent chairs with door/window clearance, auto overflow seating and one-click capacity completion.
- [x] Support table ↔ extra-chair dragging, sidebar drops, closing and leave-pool restore; persist snapshots and history.
- [x] Include extra chairs in PNG/PDF indexes, check-in coverage, student navigation labels/maps and speech.
- [x] Passed 54 focused tests and typecheck; signed-in browser seated 20 people into 2 tables + 8 extra chairs, dragged across zones, saved/restored history and downloaded clear PNG/2-page PDF. A 390px signed-out phone checked in a right-wing student and showed the correct highlight/navigation/speech control. Temporary histories/sessions were deleted; real phones and a separate narrow-screen close/leave-pool interaction script remain unverified.

# Student formula rendering
- [x] Render formulas throughout student questions, options, submitted answers, reference answers and practice feedback.
- [x] Prevent tall and long formulas from clipping; verify math, physics and chemistry rendering.
- [x] Run focused regression tests and student answer/review browser checks (9 tests passed; real temporary session submitted and read back; test data deleted).

# Classroom startup roster protection
- [x] Keep the current workspace roster on automatic draft load; clear conflicting occupants while retaining room structure and zones. Stale zone bindings do not drive the generic auto-seat button after a roster switch.
- [x] Passed 38 regression tests including explicit history restore, identity conflicts, empty and partially seated rosters. Signed-in browser loaded 60 students from an existing class, retained all identities on seat entry, cleared stale occupants, auto-seated all 60 and preserved seats on re-entry; no cloud rows changed. Browser actions used keyboard activation because the existing sidebar overlapped click targets; pointer layout remains outside this fix.

# Formula puzzle editor
- [x] Add draggable, sortable formula blocks with editable math and chemistry fields and live preview.
- [x] Preserve existing templates and direct LaTeX editing; verify assembly, reorder, edit, delete and insertion (9 focused tests passed; real editor drag/reorder/insert verified).

# WeChat roster access
- [x] Make the mobile roster entry and empty-roster import action visible.
- [x] Keep drawer actions within the visible viewport; retain class-library import labels on phones (360px signed-in check passed).
- [x] Fall back to manual paste when clipboard access is unavailable and verify import end to end (15 tests passed; WeChat simulation imported two names and read them back after reload).

# Phone QR casting
- [x] Add private single-phone rooms and PC QR receiver with fullscreen, rotation, pause and capture.
- [x] Add mobile camera, supported screen sharing, photo casting and snapshot fallback with permission/error states.
- [x] Verify two-browser transmission, room isolation and desktop/mobile rendering (camera snapshot fallback and photos delivered; second phone rejected; closing revokes access). Real phones and unrestricted WebRTC networks remain unverified.

# Seat PDF printing choices
- [x] Add independent student-number sorting and printing choices to all existing seat-index PDF scenes; leave seat positions unchanged.
- [x] Verify sorting, hidden number layout and scene number lookup (38 tests passed); import a numbered roster and download all four PDF option combinations, checking native index text and rendered pages.

# Cross-class seating recovery
- [x] Preserve every saved seat and rebuild the full roster in manual and startup restoration.
- [x] Keep cross-class history accessible; repaired all 19 report records with 616-person rosters and combined class tags, verifying unchanged seat hashes.
- [x] Passed 25 regression tests and signed-in 616-person cloud history restore, save/readback and startup reload; removed temporary cloud records. The event owner's records were verified through database reads, not an impersonated browser session.

# Restore seating count consistency
- [x] Replace rather than append the restored workspace roster; keep only occupied-seat identities and clear unrelated leave state.
- [x] Build classroom check-in candidates and saved seat rosters only from occupied seats; preserve actual attendance records and duplicate-name warnings.
- [x] Passed 35 regression tests; signed-in browser restored 700 workspace entries / 1100 saved entries to 616 seats, verified matching check-in candidates, repeated restore, cloud save/readback and reload, and removed temporary cloud rows. Duplicate names still require disambiguation; real attendance records were not modified.
# Restored check-in roster and duplicate identities
- [x] Repaired all 19 report histories: 4042 → 李鹏-电气, 4025 → 李鹏-车辆, retaining all 616 occupied seat locations.
- [x] Reset stale check-in draft and QR selection on classroom history/startup restoration; historical attendance remains unchanged.
- [x] Passed 38 regression tests; signed-in browser restored a 685-entry snapshot to 616 roster/seat/check-in names, created/read back a real QR session, restored again to a fresh draft and reloaded with 616 seats; removed temporary cloud history/session.

# Seat record and lookup naming
- [x] Display saved classroom names without residual class prefixes; prefer the explicit name for lookup sessions without duplicate seat labels or dates.
- [x] Passed 15 regression tests and signed-in save/readback checks with a residual 科级 tag; student pages displayed both exact custom names and renaming generated a fresh QR session. Temporary cloud records removed; build OK.

# Venue class zones
- [x] Added rectangular row/column and pointer selection, class binding, capacity validation and independent zone ordering to the classroom grid; existing auto-seat respects zones.
- [x] Persisted zones and captured class rosters with seating history; added chart outlines/legend, region-aware lookup speech labels and full/selected-zone PDF indexes.
- [x] Passed 52 tests including 619 attendees across four zones, invalid/closed/locked seats; signed-in four-class seating/save/readback/restore/reload, anonymous 390px WeChat-sized lookup, PDF visual check and pointer-drag/496px controls verified. Removed temporary cloud rows; real-device WeChat remains unverified.

# Zone entrance printing
- [x] Added zone/class scope, 1–8 rows per A4 landscape page, original seat labels, optional student numbers, combined PDF and independent PDF ZIP downloads; wide charts split only between seats.
- [x] Passed 36 focused tests and signed-in four-class/55-person workspace downloads: 12-page combined PDF, four independent 3-page PDFs, selected-class 3-page PDF and 8-row single page. Checked rendered pages for clear names, Ctrl-adjusted/closed slots and original coordinates; 886px/390px controls had no horizontal overflow or runtime errors. No cloud data modified; physical printer and real phones unverified.

# Class library progressive loading
- [x] Render the college/class directory independently; fetch lightweight counts in the background and full student rows only for the selected class.
- [x] Keep loading/error/retry states local to the roster, discard late class responses and refresh counts after roster changes; no database/index/cache changes.
- [x] Passed focused regression tests; signed-in 591px browser showed the directory in 0.53s while count requests were delayed 6s, then loaded the selected class's real 32-student roster with no runtime errors. No cloud rows changed; not published.

# Class student lookup indexes
- [x] Confirmed only the primary-key index exists; the 655-student class query scans the full table and filters out 10,261 unrelated rows.
- [x] Applied both requested B-tree indexes and refreshed table statistics; both indexes are valid/ready. No access rules or student rows changed.
- [x] Identical 655-student query switched from Seq Scan to Bitmap Index Scan on the composite index (5.583ms → 2.324ms, 149 cached blocks → 20 cached/read blocks); class-only query uses the class_id index. Broad reads may still legitimately use sequential scans.
- [x] Passed 9 regressions; signed-in UI opened directory in 0.948s and loaded the real 655-student class in 0.486s, then read back all 655 students in the workspace without runtime errors. Indexes are live; the preceding frontend change still needs publication.

# Class library memory cache
- [x] Added a per-account, 60-second in-memory cache for the directory, counts and viewed class rosters; fresh entries render without requests, while stale entries remain visible during silent revalidation.
- [x] Directory edits/reorders and student edits update the cache; imports and count changes invalidate the affected data. Progressive loading, retry and late-response protection remain intact.
- [x] Passed 9 focused tests covering repeat-open, account isolation, TTL and stale revalidation. Signed-in browser reopened real directory/counts and a 32-student roster with zero repeated requests and no runtime errors; no cloud rows changed. Not published.

# Board wall burst handling (teacher screen)
- [x] Realtime card inserts/updates/deletes are queued for 300ms and applied in one list update; approved/sorted cards are memoized.
- [x] Image cards reserve a fixed 160px slot and fade in, so loading pictures no longer move other cards.
- [x] Passed 35 tests; signed-in browser showed 30 submissions in one screen update and no card movement after 8 delayed images loaded. Temporary board removed; not published. Student-page and upload changes (plans 1, 3, 4) not started.

# Board history on-demand loading
- [x] Board list reads light columns in pages, shows a per-account local copy first and refreshes in the background; a board's roster is fetched when it is opened, and settings saves leave an unloaded roster untouched.
- [x] Class filter is collapsed by default: opening it reads colleges/classes only; choosing a college/class reads those rosters and board rosters. The roster-link dialog now reads the class library to the end instead of stopping at 1000 students.
- [x] Passed board tests; signed-in browser: 0 class/student requests on entry, list from local copy in ~0.36s with the server held back, one roster request for the chosen class (6/269), board opened in ~60ms. No cloud rows changed; not published. Plans 1 and 3 not started.

# Student board page: minimal submit mode
- [x] No live subscription or automatic class-card fetch on the student scan page
- [x] "My submissions" open by default on top (withdraw / resubmit)
- [x] "View class work" on demand: 24 cards per page, small image previews only

- [x] Auto AI quota: signup/approval write 3 per day, 62 existing users backfilled, registered default restored to 3

# Admin AI usage statistics
- [x] Successful AI deductions are aggregated by user, UTC billing date and all 15 existing feature scenes, separating daily free, purchased-total and unlimited usage without storing prompts or generated content.
- [x] Admin AI tab now opens consumption statistics with date/user/scene filters, whole-result summary cards, daily remaining counts and server pagination; original settings remain under 额度配置. Existing 166 uses are preserved as unclassified history.
- [x] Passed 8 focused tests and signed-in desktop/mobile browser checks for totals, filters, pagination and original settings; real quota-function logging verified with temporary rows removed afterward. Frontend changes are not published.
