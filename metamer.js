// Same Until the Lamp: show today's precomputed metameric pair (pairs.json, built by build.py).
"use strict";

function dayIndex(d) {
  // 0-based day of the year in local time; Jan 1 = 0, Dec 31 = 364 or 365
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 864e5);
}

function pickDate() {
  const m = /[?&]d=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (!isNaN(d) && d.getMonth() === +m[2] - 1) return d;
  }
  return new Date();
}

function isoDate(d) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function chart(svg, nm, curves, colours) {
  const W = 600, H = 260, L = 70, R = 10, T = 14, B = 34;
  const x = v => L + (v - nm[0]) / (nm[nm.length - 1] - nm[0]) * (W - L - R);
  const y = v => T + (1 - v) * (H - T - B);
  let s = `<line class="axis" x1="${L}" y1="${y(0)}" x2="${W - R}" y2="${y(0)}"/>` +
          `<line class="axis" x1="${L}" y1="${y(1)}" x2="${W - R}" y2="${y(1)}"/>` +
          `<text class="lbl" x="${L - 6}" y="${y(1) + 4}" text-anchor="end">100%</text>` +
          `<text class="lbl" x="${L - 6}" y="${y(0) + 4}" text-anchor="end">0%</text>`;
  for (const w of [400, 500, 600, 700]) s += `<text class="lbl" x="${x(w)}" y="${H - 8}" text-anchor="middle">${w} nm</text>`;
  curves.forEach((c, i) => {
    const pts = c.map((v, j) => `${x(nm[j]).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    s += `<polyline fill="none" stroke="${colours[i]}" stroke-width="3" points="${pts}"${i ? ' stroke-dasharray="7 4"' : ""}/>`;
  });
  svg.innerHTML = s;
}

async function main() {
  const date = pickDate();
  const data = await (await fetch("pairs.json")).json();
  const day = data.days[Math.min(dayIndex(date), data.days.length - 1)];
  const $ = id => document.getElementById(id);
  const stage = $("stage"), sw = [$("s0"), $("s1")], state = $("state"), btn = $("toggle"), ledBtn = $("led");
  $("date").textContent = date.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  // Yesterday's pair, and so on back; forward only as far as today, so tomorrow stays new.
  const shift = n => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  const now = new Date(), isToday = isoDate(date) === isoDate(now);
  $("prev").href = "?d=" + isoDate(shift(-1));
  if (isoDate(date) < isoDate(now)) { $("next").href = "?d=" + isoDate(shift(1)); $("next").hidden = false; }
  $("today").hidden = isToday;
  if (!isToday) $("share").textContent = "Share this pair";

  // Two lamps: the old incandescent (CIE A) and a warm-white LED (CIE LED-B1), the bulb most homes have now.
  const LAMP_NAME = { bulb: "Bulb", led: "LED" };
  let on = null, timer = null, adapted = false, shown = "daylight";
  // "See the squares as": null for the reader's own eyes, or "deutan"/"protan", whose colours (day.cvd, build.py)
  // are the shown ones run through Machado 2009, the very squares day.deutan and day.protan measure.
  let sim = null;
  const SIM_NAME = { deutan: "deuteranopia", protan: "protanopia" };
  const colours = (e, which) => sim ? e.cvd[sim][which] : e[which];
  function paint(which) {
    shown = which;
    stage.style.backgroundColor = sim ? data.grey_cvd[sim][which][0] : data.grey[which];
    sw.forEach((el, i) => { el.style.backgroundColor = colours(day, which)[i]; });
  }
  // Only deuteranopia ever falls under 5 (test.py holds protanopia >= 5), and then "no longer the same" is untrue.
  function adaptedText(which) {
    const n = sim && day[(which === "led" ? "led_" : "") + sim];
    return sim && n < 5 ? `…then your eyes adjust, but with ${SIM_NAME[sim]} they stay nearly one colour.`
      : "…then your eyes adjust, and the two squares are no longer the same colour.";
  }
  function daylight() {
    clearTimeout(timer);
    stage.classList.remove("raw");
    paint("daylight");
    on = null; adapted = false;
    btn.textContent = "Switch on the warm bulb";
    ledBtn.textContent = "…or a warm LED";
    state.textContent = "Daylight: the two squares match.";
  }
  function lamp(which) {
    clearTimeout(timer);
    on = which; adapted = false;
    stage.classList.add("raw");
    paint(which + "_raw");
    state.textContent = `${LAMP_NAME[which]} on: everything goes orange at first…`;
    btn.textContent = which === "bulb" ? "Back to daylight" : "Switch on the warm bulb";
    ledBtn.textContent = which === "led" ? "Back to daylight" : "…or a warm LED";
    describe(which);
    timer = setTimeout(() => {
      stage.classList.remove("raw");
      paint(which);
      adapted = true;
      state.textContent = adaptedText(which);
    }, 700);
  }
  btn.addEventListener("click", () => { on === "bulb" ? daylight() : lamp("bulb"); });
  ledBtn.addEventListener("click", () => { on === "led" ? daylight() : lamp("led"); });
  daylight();

  // How far apart, in the unit the pair was built in; the day's own numbers, checked against its curves by test.py.
  $("gap").textContent = `How far apart, in CIEDE2000 units (about 1 is the smallest difference most people can see side by side): ` +
    `${day.match.toFixed(1)} in daylight, ${Math.round(day.split)} under the bulb, ${Math.round(day.led_split)} under a warm LED.`;

  // Every split runs green against magenta, the axis a deuteranope barely sees (day.deutan and day.led_deutan,
  // Machado 2009, re-derived from the shown squares by test.py). The LED's bluer peak usually leaves the pair
  // further apart for them (on 363 of 366 days), so name both lamps, and point to the past day that splits most.
  const cvdBest = e => Math.max(e.deutan, e.led_deutan);
  let best = null;
  for (let k = 0; k < 366; k++) {
    const t = shift(-k), e = data.days[Math.min(dayIndex(t), data.days.length - 1)];
    if (!best || cvdBest(e) > cvdBest(best.e)) best = { t, e };
  }
  const dn = Math.round(day.deutan), ln = Math.round(day.led_deutan);
  // last year's November 25 must not read as tomorrow on November 24: give the year when it differs
  const bestLamp = best.e.led_deutan >= best.e.deutan ? "a warm LED" : "the bulb";
  $("cvd").innerHTML = `Red-green colour-blind? With deuteranopia (simulated), this pair is ${dn} apart under the bulb and ${ln} under a warm LED` +
    (dn < 5 && ln < 5 ? `, so under either lamp it may still look like one colour to you.`
      : dn < 5 ? `, so try the LED: under the bulb it may still look like one colour to you.`
      : ln < 5 ? `, so try the bulb: under the LED it may still look like one colour to you.` : `.`) +
    (isoDate(best.t) === isoDate(date) ? ` No pair in the past year comes apart more for you.`
      : ` The pair from <a href="?d=${isoDate(best.t)}">${best.t.toLocaleDateString(undefined, { month: "long", day: "numeric", year: best.t.getFullYear() === date.getFullYear() ? undefined : "numeric" })}</a>` +
        ` comes apart most for you: ${Math.round(cvdBest(best.e))}, under ${bestLamp}.`) +
    // Protanopia, the other red-green kind and about as common, sees these splits far better (never under 6 on any
    // day, test.py holds that): without this, a protanope read deuteranopia's warning as their own.
    ` With protanopia, the other kind, it is ${Math.round(day.protan)} apart under the bulb and ${Math.round(day.led_protan)} under a warm LED.`;

  // The week strip and the chart show the last lamp switched on (the bulb until one is): someone who tried
  // the LED, the lamp they own, should not be shown the bulb's colours under a caption that says "the bulb".
  function describe(which) {
    const lampName = which === "led" ? "a warm LED" : "the bulb";
    // The week ending on the shown day: each tile is that day's pair, daylight on top, the lamp below.
    $("week").innerHTML = [6, 5, 4, 3, 2, 1, 0].map(k => {
      const t = shift(-k), e = data.days[Math.min(dayIndex(t), data.days.length - 1)];
      const cells = [...colours(e, "daylight"), ...colours(e, which)].map(c => `<span style="background:${c}"></span>`).join("");
      return `<a href="?d=${isoDate(t)}"${k ? "" : ' aria-current="page"'}><span class="tile">${cells}</span>` +
        `${t.toLocaleDateString(undefined, { weekday: "short" })}<br>${t.getDate()}</a>`;
    }).join("");
    const as = sim ? ` Colours as ${SIM_NAME[sim]} sees them (simulated).` : "";
    $("weeknote").textContent = `Top half: the pair in daylight. Bottom half: the same pair under ${lampName}.${as} Tap a day to try it.`;
    chart($("chart"), data.nm, day.curves, colours(day, which));
    $("legend").textContent = `Solid line: the left square. Dashed: the right square. Each line is drawn in the colour its square takes under ${lampName}.${as}`;
  }
  describe("bulb");

  // The switch repaints whatever is showing, in place: the lamp, the flash or daylight, the strip and the chart.
  const simBtns = [...document.querySelectorAll("#sim button")];
  simBtns.forEach(b => b.addEventListener("click", () => {
    sim = b.dataset.sim || null;
    simBtns.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    paint(shown);
    describe(on || "bulb");
    if (adapted) state.textContent = adaptedText(on);
  }));

  $("share").addEventListener("click", async () => {
    // The day's own stub (card.py): its link preview shows THIS pair, and it forwards ?d= to this page.
    const url = new URL(`day/${String(dayIndex(date)).padStart(3, "0")}.html?d=${isoDate(date)}`, location.href).href;
    const text = "These two squares are the same colour, until you switch on a lamp.";
    try {
      if (navigator.share) await navigator.share({ title: "Same Until the Lamp", text, url });
      else { await navigator.clipboard.writeText(url); state.textContent = "Link copied."; }
    } catch (e) { /* share sheet dismissed */ }
  });
}

main().catch(e => { document.getElementById("state").textContent = "Could not load today's pair: " + e.message; });
