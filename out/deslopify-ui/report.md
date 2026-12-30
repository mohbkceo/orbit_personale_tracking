# Orbit Weekly Planner visual check

The planner is new. [Before](before.png) shows the first working version at 1440 × 900. [After](after.png) shows the same test account at the same size after refinement.

## Findings

I found 0 of 21 patterns that needed removal from the planner. I kept the existing navigation, the functional day separators, and a single star on scheduled priorities. The week has one outer surface. The review expands in place. No additional images or other assets are needed.

| Check | Count in planner | Result |
| --- | --- | --- |
| 1. Decorative stripes | 0 | Today uses a filled date and a subtle background. |
| 2. Nested outlined cards | 0 | Dividers separate day drop targets. |
| 3. Colored italic accents | 0 | Shared heading styles. |
| 4. Uppercase labels above headings | 0 | Direct headings. |
| 5. Decorative badges | 0 | The star identifies a weekly priority. |
| 6. Monospace UI labels | 0 | Shared typefaces. |
| 7. Spelled-out counts | 0 | Completion ratios use digits. |
| 8. Long headings | 0 | The focus prompt appears only in the empty state. |
| 9. Emoji icons | 0 | Lucide icons. |
| 10. Placeholder images | 0 | The planner needs no imagery. |
| 11. Overstuffed sections | 0 | Additional actions stay in menus and the review. |
| 12. Labeled visual metaphors | 0 | Direct task controls. |
| 13. Text demos | 0 | Users can act on each task. |
| 14. Glass cards | 0 | Solid surfaces. |
| 15. Repeated decorative shadows | 0 | The main surface uses the panel token. |
| 16. Low-contrast body copy | 0 | See measured contrast below. |
| 17. Decorative motion | 0 | Motion follows existing interaction states. |
| 18. Heavy entrance sequences | 0 | No per-item entrances. |
| 19. Unverifiable proof | 0 | No marketing claims. |
| 20. Purple gradients | 0 | Orbit accent tokens. |
| 21. Decorative dark glows or grids | 0 | The table grid separates actual dates. |

## Refinements and verification

- Aligned times with task titles on wider screens and used shorter weekday labels at narrower desktop widths.
- Replaced an empty 0/0 focus count with a short limit hint.
- Checked the agenda and day picker down to 320 pixels. Users can tap the title to move a task and set a time without dragging.
- Chromium showed seven columns at 1024, 1100, 1280 and 1440 pixels, with a single column at 320, 390 and 768 pixels. No horizontal page overflow appeared.
- Orbit’s default light theme gives 17.79 to 1 for text on the panel, 5.56 to 1 for muted copy, and 4.96 to 1 for white text on the selected date. Default dark text and muted copy on the dark panel measure 14.15 and 7.13 to 1.
- The browser run used an isolated MongoDB instance and test tasks. It covered adding a focus task, dragging it into a day, changing the time, completing it, saving a reflection, leaving and returning to the week, and moving a timed task through the mobile picker.

[Agenda](mobile.png) · [Review](review.png) · [Arabic desktop](rtl.png) · [Arabic agenda](rtl-mobile.png)

## Interface files

The main interface is in `client/src/pages/WeeklyPlanner.jsx` and `client/src/components/PlannerPicker.jsx`. The integration also touches `App.jsx`, `components/navigation.js`, `components/TaskRow.jsx`, `components/forms/TaskForm.jsx`, `components/useTasks.jsx`, `pages/Dashboard.jsx`, `pages/Reminders.jsx`, `i18n/locales/panel.js`, `hooks/useData.js`, `hooks/useTaskRefresh.js`, `api/client.js` and `shared/plannerDates.js`.
