// Иконка-щит, рисуется на лету. Состояния:
//   list   — сайт в списке browser-vpn (зелёный, галочка)
//   vpn    — сайт и так идёт через VPN по другому правилу (синий, галочка)
//   direct — сайт идёт напрямую, можно добавить (серый, плюс)
//   unknown — маршрут узнать не удалось (серый контур, в подсказке причина)
//   none   — не веб-страница (серый контур)
const ICON_STATES = {
  list: { fill: "#16a34a", mark: "check", title: "Сайт в списке VPN" },
  vpn: { fill: "#2563eb", mark: "check", title: "Сайт идёт через VPN по другому правилу" },
  direct: { fill: "#8b8f98", mark: "plus", title: "Сайт идёт напрямую — нажмите, чтобы добавить в VPN" },
  unknown: { fill: null, mark: null, title: "Маршрут сайта неизвестен" },
  none: { fill: null, mark: null, title: "Отправить сайт через VPN" },
};

function drawShield(size, state) {
  const { fill, mark } = ICON_STATES[state];
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext("2d");
  g.scale(size / 16, size / 16);

  const shield = new Path2D("M8 0.8 L14.4 3.2 V7.8 C14.4 11.6 11.7 14.3 8 15.4 C4.3 14.3 1.6 11.6 1.6 7.8 V3.2 Z");
  if (fill) {
    g.fillStyle = fill;
    g.fill(shield);
  } else {
    g.strokeStyle = "#8b8f98";
    g.lineWidth = 1.4;
    g.stroke(shield);
  }

  g.strokeStyle = "#fff";
  g.lineWidth = size <= 16 ? 1.9 : 1.6;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  if (mark === "check") {
    g.moveTo(5, 8.2);
    g.lineTo(7.2, 10.3);
    g.lineTo(11.2, 5.9);
  } else if (mark === "plus") {
    g.moveTo(8, 4.9);
    g.lineTo(8, 11.1);
    g.moveTo(4.9, 8);
    g.lineTo(11.1, 8);
  }
  g.stroke();
  return g.getImageData(0, 0, size, size);
}

const iconCache = {};
function iconImageData(state) {
  return (iconCache[state] ??= { 16: drawShield(16, state), 32: drawShield(32, state) });
}
