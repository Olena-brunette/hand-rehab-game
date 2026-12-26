# UX, visual style, accessibility

## Visual concept
- An official agreed visual concept exists at a ChatGPT link (five mock-up screens; not a game implementation); if inaccessible, use the textual description and Appendix A, do not stop (src: .source-docs/space-workshop-harness.md#1). The link is not accessible to agents (see open-questions.md Q-03).
- Style: adult sci-fi, dark graphite-blue space, station interior panels, thin glowing circuit lines, turquoise/light-blue accents, yellow-amber signals, green confirmation, calm glow; large readable labels; original simple SVG/CSS elements (src: .source-docs/space-workshop-harness.md#2).
- Not: a children's medical interface, stock photos, heavy animations, imitation of protected game assets (src: .source-docs/space-workshop-harness.md#2).

## Screens
- **Main (station):** station repair progress, five distinguishable rooms (Плата, Пульт керування, Енергоконтакти, Маніпулятор, Вантажний відсік), current level of each, start/continue button, history and settings; any room accessible from the start, none locked (src: .source-docs/space-workshop-harness.md#2).
- **Game screen:** «Назад», mode name, level, short clear task, playing field, current task progress, pause/repeat/next-level buttons, separate «Почати з першого рівня» button; buttons must really work (src: .source-docs/space-workshop-harness.md#2).
- **Reset confirmation:** clear confirmation explaining that history is kept (src: .source-docs/space-workshop-harness.md#2).
- **After completion:** non-punitive feedback, next level, repeat or exit (src: .source-docs/space-workshop-harness.md#2).
- **Settings** and **history** are separate screens (src: .source-docs/space-workshop-harness.md#1).
- No static placeholder buttons (src: .source-docs/space-workshop-harness.md#7 item 2).

## Layout and responsiveness
- Phone portrait/landscape, tablet portrait/landscape, desktop; narrow = vertical stack, wide = field and control panel side by side (src: .source-docs/space-workshop-harness.md#2).
- Плата and Пульт especially convenient in landscape; on rotation seed, parts, step and done actions are preserved (src: .source-docs/space-workshop-harness.md#2).
- No orientation lock or required fullscreen; handle resize, safe-area, viewport change, camera off, minimise (src: .source-docs/space-workshop-harness.md#2).
- No overflow of service elements, accessible navigation, field fit (src: .source-docs/space-workshop-harness.md#7 item 6).

## Accessibility
- Touch/pointer, mouse and keyboard; meaningful focus states (src: .source-docs/space-workshop-harness.md#2).
- Buttons generally 44×44 CSS px or larger; small game targets only as configurable difficulty; service buttons never small (src: .source-docs/space-workshop-harness.md#2).
- Do not rely only on colour or sound; reduced motion, mute, contrast, clear text (src: .source-docs/space-workshop-harness.md#2).
- Control without dragging if more comfortable; drag remains available for motor practice, tap-to-select/tap-to-place as alternative (src: .source-docs/space-workshop-harness.md#2).
- G2 keyboard/mouse mode is available but explicitly distinct from training touch (src: .source-docs/space-workshop-harness.md#3 G2 AC).

## Appendix A summary (HTML/CSS visual reference)
Full CSS is in the source; reference it, do not copy (src: .source-docs/space-workshop-harness.md#Appendix A).
- **Usage rules:** self-contained HTML fragment, not a game; do not use fake numbers, CSS-radio navigation or demo stubs as production logic; transfer the visual language to React, implement real mechanics, add the Manipulator screen missing from the mock-up; the preview may be kept as a local fixture only if useful (src: .source-docs/space-workshop-harness.md#Appendix A, line 120).
- **Palette (key colours):** page background `#0a101b`; text `#e9f4ff`; muted text `#9db3c7`; screen gradient `#20394f → #101a2c → #0e1624`; borders `#34495e`/`#395565`; panel fill `#1a3043`; turquoise accent/CTA gradient `#70f4cf → #42c2a8`; progress fill `#80f4d1`; amber signal `#ffd279`/`#ffca6e`/`#f5cf76`; PCB green `#10433e` with traces `#22746c`; success `#7befc8`; font `system-ui, -apple-system, sans-serif` (src: .source-docs/space-workshop-harness.md#Appendix A, style block).
- **Components:** `.screen` (rounded 28px panel), `.top` bar with `.pill` and `.topbutton` («‹ Назад»), `h1`/`h2` headings, `.sub` subtitle, `.hero` with CSS robot, `.room` list item (icon, title, small caption, arrow), `.cta` primary button, `.outline` secondary button, `.progress` bar, `.indicator` step dots, `.gamearea`, `.pcb` grid with `.slot` (dashed / `.filled` / `.active` amber), `.tray` with `.chip` parts, `.keys` five-key grid with `.lit` key, `.handstage` with camera label and SVG hand schema, `.target` hint, `.levels`/`.level.on` selector, `.cargo-orb`, `.caption` (src: .source-docs/space-workshop-harness.md#Appendix A).
- **Responsive behaviour in mock-up:** ≤650px single-screen with sticky tab switcher; container ≥620px two-column grid (field left, controls right); ≥900px larger field and keys (src: .source-docs/space-workshop-harness.md#Appendix A, media/container queries).
- **Mock-up screens and texts:** Станція («Космічна майстерня», «Віднови станцію. Один рух за раз.», «ОБЕРИ ЗАВДАННЯ», CTA «Почати ремонт», caption «Завдання без обмеження часу»); Мікросхеми («Віднови плату», «Встановити / повторити», «Демонстрація взаємодії, не лікувальний режим»); Енергоконтакти («Заряджай контакти», «Наблизь великий палець до вказівного.», «Рух у доступній амплітуді», «Розпізнавання кисті ще не підключено»); Пульт («Запусти двигун», «Зараз: безіменний палець», «Ілюстрація рівня, без таймера»); Вантажний відсік («Завантаж корабель», items М’яч «Хват · за програмою», Еспандер «Опір · за програмою», «Камера не вимірює силу хвату») (src: .source-docs/space-workshop-harness.md#Appendix A, HTML).
- Mock-up shows "N / 10 рівнів" per room and an energy pill "⚡ 120"; these are fake numbers per the usage rule above (src: .source-docs/space-workshop-harness.md#Appendix A).
