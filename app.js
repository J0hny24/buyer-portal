const el = (id) => document.getElementById(id);
const money = (n) => (n / 100).toLocaleString("ru-RU") + " ₽";
const steps = ["Заявка принята", "Подбор товаров", "Предложение готово"];
// Оплата может измениться без перехода на новый этап обработки.
const scenarios = {
  received: {
    stage: 0,
    title: "Получили вашу заявку",
    hint: "Проверяем список. Затем подберём товары и уточним цены. Пока ничего делать не нужно.",
    note: "Счёт появится, когда подберём первые товары",
  },
  matching: {
    stage: 1,
    hint: "Уточняем наличие тройника DN160/110 45°. Если добавим его в счёт, сумма увеличится. Дождитесь окончания подбора.",
    note: "За 9 позиций. Итог может измениться",
  },
  ready: {
    stage: 2,
    payment: "unpaid",
    title: "Подбор завершён",
    hint: "По согласованию с вами тройник исключён. Проверьте 9 позиций и скачайте итоговый счёт. После оплаты начнём отгрузку.",
    note: "Итого за 9 позиций",
  },
  paid: {
    stage: 2,
    payment: "paid",
    title: "Подбор завершён",
    hint: "В заказе 9 позиций, тройник исключён по согласованию. Ждите уведомления об отгрузке. Дополнительных действий не требуется.",
    note: "Получена полная оплата",
  },
};
const icons = {
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  building: "M4 21V4h11v17M15 10h5v11M2 21h20M8 8h3m-3 4h3m-3 4h3",
  time: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  check: "m5 12 5 5 9-10",
};
function icon(name) {
  return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
// Текст учебных данных вставляется как обычный текст, без разметки.
function escapeText(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderSteps(stage) {
  return steps
    .map((name, index) => {
      const done = index < stage || stage === steps.length - 1;
      const current = index === stage ? 'aria-current="step"' : "";
      const marker = done ? icon("check") : index + 1;
      return `<li class="${index <= stage ? "active" : ""}" ${current}>
      <b>${marker}</b>${name}
    </li>`;
    })
    .join("");
}

function renderOffer(item, matched, stage) {
  if (matched) {
    return `${escapeText(item.supplierName)}<em>${escapeText(item.supplierSku)}</em>`;
  }
  if (stage === 2)
    return '<span class="waiting excluded">Исключено из счёта</span>';
  return `<span class="waiting">${icon("time")}Ожидает подбора</span>`;
}

function render(order) {
  let filter = 0;
  const {
    stage,
    payment = order.paymentStatus,
    title,
    hint,
    note,
  } = scenarios[el("state").value];
  const paid = payment === "paid";
  const invoice =
    stage === 2
      ? "invoice-final.pdf"
      : encodeURIComponent(order.invoice.filename);
  const paymentText =
    stage === 0 ? "Счёт не выставлен" : paid ? "Оплачен" : "Не оплачен";
  const matched = (x) => stage > 0 && x.status === "matched";
  const priced = order.items.filter(matched);
  const remaining = order.items.length - priced.length;
  const total = priced.reduce(
    (sum, x) => sum + x.quantity * x.unitPriceKopecks,
    0,
  );
  const pending = ["Ожидают", "В подборе", "Исключено"][stage];
  el("summary").innerHTML = `
    <section class="progress">
      <ol>${renderSteps(stage)}</ol>
      <h2>${title ?? `Подобрано ${priced.length} из ${order.items.length} позиций`}</h2><p>${hint}</p>
      ${stage === 1 ? '<a href="#goods" id="show">Показать позицию в подборе ↓</a>' : ""}
    </section>
    <section class="bill">
      <div class="billhead">${stage ? "Счёт № " + escapeText(order.invoice.number) : "Оплата"}<strong class="${paid ? "paid" : ""}">${paymentText}</strong></div>
      <div class="total">${stage ? money(total) : "Расчёт впереди"}</div>
      <p>${note}</p>
      ${stage ? `<a class="download" href="./${invoice}" download="${encodeURIComponent(order.invoice.number)}${stage === 2 ? "-final" : ""}.pdf">${icon("download")}Скачать счёт <small>PDF</small></a><small>Учебный счёт · Не для оплаты</small>` : ""}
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
  const buttons = Array.from(el("filters").children);
  buttons.forEach((btn, i) => {
    btn.onclick = () => {
      filter = i;
      renderItems();
    };
  });
  function renderItems() {
    buttons.forEach((btn, i) =>
      btn.setAttribute("aria-pressed", String(i === filter)),
    );
    el("items").innerHTML = order.items
      .filter((x) => filter === 0 || matched(x) === (filter === 1))
      .map((x) => {
        const ok = matched(x);
        const eta =
          ok && x.shippingEta
            ? escapeText(x.shippingEta)
                .replace("-", "–")
                .replace(/ (после .+)$/, " <em>$1</em>")
            : "—";
        return `<article class="row">
        <div class="request"><small>В заявке</small>${escapeText(x.clientName)}</div>
        <div class="offer"><small>Предложение</small>${renderOffer(x, ok, stage)}</div>
        <div><small>Кол-во</small>${x.quantity} ${escapeText(x.unit)}</div>
        <div><small>Цена за ед.</small>${ok ? money(x.unitPriceKopecks) : "—"}</div>
        <div><small>Сумма</small><b>${ok ? money(x.lineTotalKopecks) : "—"}</b></div>
        <div><small>Отгрузка</small>${eta}</div>
      </article>`;
      })
      .join("");
  }
  renderItems();
}
async function init() {
  const response = await fetch("./order.json");
  if (!response.ok) throw Error("order");
  const order = await response.json();
  const matched = order.items.filter((x) => x.status === "matched");
  if (
    order.items.length !== order.totalCount ||
    order.items.some(
      (x) => !Number.isSafeInteger(x.quantity) || x.quantity <= 0,
    ) ||
    matched.length !== order.processedCount ||
    matched.some(
      (x) =>
        !x.supplierName ||
        !Number.isSafeInteger(x.unitPriceKopecks) ||
        !Number.isSafeInteger(x.lineTotalKopecks) ||
        x.quantity * x.unitPriceKopecks !== x.lineTotalKopecks,
    ) ||
    matched.reduce((sum, x) => sum + x.lineTotalKopecks, 0) !==
      order.totalKopecks
  ) {
    throw Error("Несоответствие строк и суммы заявки");
  }
  el("state").value = "matching";
  const p = order.payer;
  el("number").textContent = "№ " + order.number;
  el("buyer").innerHTML =
    icon("building") + escapeText(p.name) + "<span>Реквизиты</span>";
  el("payer").innerHTML =
    `<span>ИНН ${escapeText(p.inn)}</span><span>КПП ${escapeText(p.kpp)}</span><span>${escapeText(p.address)}</span><span>${escapeText(p.email)}</span>`;
  render(order);
  el("state").onchange = () => render(order);
  el("state").disabled = false;
  document.querySelector("details").hidden = false;
  el("goods").hidden = false;
}
init().catch(() => {
  el("summary").innerHTML =
    '<p role="alert">Не удалось открыть заявку. <a href="">Повторить загрузку</a></p>';
});
