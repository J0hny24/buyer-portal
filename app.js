const el = (id) => document.getElementById(id);
const money = (n) => (n / 100).toLocaleString("ru-RU") + " ₽";
const steps = ["Заявка принята", "Подбор товаров", "Предложение готово"];
const titles = [
  "Получили вашу заявку",
  "",
  "Подбор завершён",
  "Подбор завершён",
];
const hints = [
  "Проверяем список. Затем подберём товары и уточним цены. Пока ничего делать не нужно.",
  "Уточняем наличие тройника DN160/110 45°. Дождитесь окончания подбора перед оплатой.",
  "По согласованию с вами тройник исключён. Проверьте оставшиеся 9 позиций и скачайте счёт.",
  "В заказе 9 позиций, тройник исключён по согласованию. Ждите уведомления об отгрузке.",
];
const icons = {
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  building: "M4 21V4h11v17M15 10h5v11M2 21h20M8 8h3m-3 4h3m-3 4h3",
  time: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  check: "m5 12 5 5 9-10",
};
function icon(name) {
  return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
let order,
  filter = 0;

function render() {
  const phase = el("state").selectedIndex;
  const stage = Math.min(phase, 2);
  const paid = phase === 3;
  const matched = (x) => stage > 0 && x.status === "matched";
  const priced = order.items.filter(matched);
  const remaining = order.items.length - priced.length;
  const total = priced.reduce(
    (sum, x) => sum + x.quantity * x.unitPriceKopecks,
    0,
  );
  const pending = stage === 2 ? "Исключено" : "В подборе";
  const payment = ["Счёт не выставлен", "Не оплачен", "Не оплачен", "Оплачен"][
    phase
  ];
  el("summary").innerHTML = `
    <section class="progress">
      <ol>${steps.map((s, i) => `<li class="${i <= stage ? "active" : ""}" ${i === stage ? 'aria-current="step"' : ""}><b>${i < stage || stage === 2 ? icon("check") : i + 1}</b>${s}</li>`).join("")}</ol>
      <h2>${stage === 1 ? "Подобрано " + priced.length + " из " + order.items.length + " позиций" : titles[phase]}</h2><p>${hints[phase]}</p>
      ${stage === 1 ? '<a href="#goods" id="show">Показать позицию в подборе ↓</a>' : ""}
    </section>
    <section class="bill">
      <div class="billhead">${stage ? "Счёт № " + order.invoice.number : "Оплата"}<strong class="${paid ? "paid" : ""}">${payment}</strong></div>
      <div class="total">${stage ? money(total) : "Расчёт впереди"}</div>
      <p>${["Счёт появится после подбора товаров", "За 9 позиций. Итог может измениться", "Итого за 9 позиций", "Получена полная оплата"][phase]}</p>
      ${stage ? `<a class="download" href="./${order.invoice.filename}" download="${order.invoice.number}.pdf">${icon("download")}Скачать счёт <small>PDF</small></a><small>Учебный счёт · Не для оплаты</small>` : ""}
    </section>`;
  el("show")?.addEventListener("click", () => {
    filter = 2;
    renderItems();
    el("filters").lastElementChild.focus({ preventScroll: true });
  });
  el("filters").innerHTML = [
    "Все " + order.items.length,
    "Подобрано " + priced.length,
    pending + " " + remaining,
  ]
    .map(
      (s, i) =>
        `<button ${i === 1 && !priced.length ? "disabled" : ""}>${s}</button>`,
    )
    .join("");
  function renderItems() {
    Array.from(el("filters").children).forEach((btn, i) => {
      btn.setAttribute("aria-pressed", String(i === filter));
      btn.onclick = () => {
        filter = i;
        renderItems();
      };
    });
    el("items").innerHTML = order.items
      .filter((x) => filter === 0 || matched(x) === (filter === 1))
      .map((x) => {
        const ok = matched(x);
        const eta = ok
          ? x.shippingEta.replace("-", "–").split(" после ")[0]
          : "";
        return `<article class="row">
        <div class="request"><small>В заявке</small>${x.clientName}</div>
        <div class="offer"><small>Предложение</small>${ok ? x.supplierName + `<em>${x.supplierSku}</em>` : `<span class="waiting">${stage === 2 ? "Исключено из счёта" : icon("time") + "Ожидает подбора"}</span>`}</div>
        <div><small>Кол-во</small>${x.quantity} ${x.unit}</div>
        <div><small>Цена за ед.</small>${ok ? money(x.unitPriceKopecks) : "—"}</div>
        <div><small>Сумма</small><b>${ok ? money(x.lineTotalKopecks) : "—"}</b></div>
        <div><small>Отгрузка</small>${ok ? eta + "<em>после оплаты</em>" : "—"}</div>
      </article>`;
      })
      .join("");
  }
  renderItems();
}
async function init() {
  const response = await fetch("./order.json");
  if (!response.ok) throw Error("order");
  order = await response.json();
  const matched = order.items.filter((x) => x.status === "matched");
  if (
    order.items.length !== order.totalCount ||
    matched.length !== order.processedCount ||
    matched.some(
      (x) => x.quantity * x.unitPriceKopecks !== x.lineTotalKopecks,
    ) ||
    matched.reduce((sum, x) => sum + x.lineTotalKopecks, 0) !==
      order.totalKopecks
  ) {
    throw Error("Несоответствие строк и суммы заявки");
  }
  el("state").selectedIndex = 1;
  const p = order.payer;
  el("number").textContent = "№ " + order.number;
  el("buyer").innerHTML = icon("building") + p.name + "<span>Реквизиты</span>";
  el("payer").innerHTML =
    `<span>ИНН ${p.inn}</span><span>КПП ${p.kpp}</span><span>${p.address}</span><span>${p.email}</span>`;
  el("state").onchange = () => {
    filter = 0;
    render();
  };
  render();
}
init().catch(() => {
  el("summary").innerHTML =
    '<p role="alert">Не удалось открыть заявку. <a href="">Повторить загрузку</a></p>';
});
