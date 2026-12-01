(() => {
  const slides = Array.from(document.querySelectorAll("#deck > .slide"));
  const controls = document.querySelector(".controls");
  const picker = document.querySelector("#index");
  const previous = document.querySelector("#prev");
  const next = document.querySelector("#next");
  const counter = document.querySelector(".counter");
  let current = 0;

  function showFromUrl() {
    const found = slides.findIndex((slide) => slide.id === location.hash.slice(1));
    current = Math.max(0, found);
    slides.forEach((slide, i) => {
      slide.hidden = i !== current;
    });
    picker.value = slides[current].id;
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    counter.textContent = String(current + 1).padStart(2, "0") + " / " + slides.length;
    window.scrollTo(0, 0);
  }

  function go(index) {
    if (index < 0 || index >= slides.length || index === current) return;
    history.pushState(null, "", "#" + slides[index].id);
    showFromUrl();
  }

  picker.addEventListener("change", () => go(picker.selectedIndex));
  previous.addEventListener("click", () => go(current - 1));
  next.addEventListener("click", () => go(current + 1));
  window.addEventListener("hashchange", showFromUrl);
  window.addEventListener("popstate", showFromUrl);
  document.addEventListener("keydown", (event) => {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.target.closest('select, input, textarea, [contenteditable="true"]')
    )
      return;
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }[
      event.key
    ];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
  });
  document.documentElement.classList.add("enhanced");
  controls.hidden = false;
  showFromUrl();
})();
