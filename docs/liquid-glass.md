# Paper Den controls

The home page at `/#/find` uses the original paper background, rounded search
field and Orbit, Shelf and Grid controls. On narrow screens the switch stays
above the bottom navigation.

The results workspace, comparison view, preferences and library retain the
glass controls. The shared rules in `app/static/v2/styles/liquid-glass.css`
exclude the home page. `app/static/v2/liquid-glass.js` tracks pointer highlights
outside the home page and respects reduced motion. The 3D hall has its own
styles inside its frame.
