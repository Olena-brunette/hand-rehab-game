---
paths:
  - "src/**"
  - "app/**"
  - "packages/**"
---

# Accessibility for people with motor impairments

- Large tap targets (at least 44×44 CSS px; the exact value comes from the constitution) with generous spacing.
- Don't require simultaneous presses, double clicks, precise holds or fast repeats unless that is the exercise itself.
- The whole menu is usable with one hand and one input method. Keyboard navigation is mandatory.
- Visible focus and high contrast (WCAG 2.2 AA at minimum). State is never conveyed by color alone.
- Respect `prefers-reduced-motion`: no flashing more than 3 times per second.
- Feedback is redundant: visual and audio (audio can be muted), haptic where possible.
- Text is short and simple; instructions come with an animation or picture of the movement.
- Settings (sensitivity, speed, target size, working hand) are persisted and easy to reach.
