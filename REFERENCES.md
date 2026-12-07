# Visual references

The v2 scene is an original implementation using Three.js. It takes visual direction from:

- https://github.com/simmszh/christmas_tree — layered foliage, spiral lighting and grounding.
- https://github.com/licwits/Threejs-ChristmasTree — three-dimensional particles and soft bloom.
- https://github.com/troyxun/fireworks-simulator — launch, drag, falling sparks and fading trails.

No source from these three projects is copied into this implementation. The fireworks use an analytic drag/gravity trajectory, continuously blended into procedurally generated foliage. Three.js is bundled locally under its MIT license (assets/THREE-LICENSE.txt).

The soundtrack remains the user's supplied video excerpt, trimmed to 19.8 seconds. The explosion is aligned at 2.76 seconds.

## Local workflow

Run `npm ci`, `npm run build`, then `npm run preview`.

The website is served at http://127.0.0.1:4173/ . Add `?preview=1` for a local timeline inspection panel. Building also generates a self-contained `../dear-yue/亲爱的玥-3D预览版.html`.

The public site is https://aliang-ye.github.io/dear-yue/ . GitHub Pages serves the checked-in build from the main branch.
