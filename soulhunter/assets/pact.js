// Soul Hunter's page: the graveyard playing itself behind the title, things arriving as you reach them,
// numbers counting up, and the 20-second taste of the game.
import { attractReap, startReap } from "/haveli/reap.js";

const COUNT_MS = 1100;   // how long a number takes to count up
const SEEN_AT = 0.25;    // how much of a thing must be on screen before it arrives
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// the tally in the hero follows the souls Kael reaps behind it
const tally = document.getElementById("tally");
attractReap(document.getElementById("field"), { onReap: (n) => { tally.textContent = n.toLocaleString("en-IN"); } });

// count a number up from zero, once
function countUp(el) {
  const to = Number(el.dataset.count), plus = el.hasAttribute("data-plus") ? "+" : "";
  if (still) return;
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / COUNT_MS), eased = 1 - (1 - p) ** 3;
    el.textContent = Math.round(to * eased) + (p === 1 ? plus : "");
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// things arrive once, as they come into view; a shot takes its colour as it reaches the middle of the screen
const arrive = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add("seen"); arrive.unobserve(entry.target);
  entry.target.querySelectorAll("[data-count]").forEach(countUp);
}), { threshold: SEEN_AT });
document.querySelectorAll(".reveal").forEach((el) => arrive.observe(el));

// the game; its "Play the early test" closes it and goes down to the steps
document.getElementById("reap-start").addEventListener("click", () => startReap());
document.getElementById("reap-to-test").addEventListener("click", () => document.getElementById("reap-close").click());
