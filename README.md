# Prasanth D: portfolio

Personal site with a 3D avatar of Prasanth in three poses on a metal platform, made from his own images (`tools/make_avatar.py` in the project). The points around him run real k-means clustering.

Plain HTML, CSS and JavaScript, with no build step. Photos sit in opening panels under two tabs and open in 4K. The CT slices, journey line and other drawings are plain canvas and SVG. Edit the text in `index.html`, colours in `css/style.css` and the 3D scene in `js/scene.js`.

`Prasanth-D-CV.pdf` is the web CV and `img/share.jpg` is the picture shown when the link is shared. When you add a page or a big update, change the date in `sitemap.xml`.

To preview it locally, run `python -m http.server` in this folder and open http://localhost:8000.

3D library: [three.js](https://threejs.org) (MIT, licence in `vendor/`). Fonts: Young Serif and Figtree (SIL Open Font License).
