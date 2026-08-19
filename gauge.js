const gaugeElement = document.getElementById('speed-gauge');
const gaugeArc = document.getElementById('gauge-arc');
const gaugeNeedle = document.getElementById('gauge-needle');
const gaugeValueText = document.getElementById('gaugeValue');
const gaugeStageText = document.getElementById('gaugeStage');

const gaugeRadius = 130;
const gaugeCircumference = 2 * Math.PI * gaugeRadius;

function createGaugeScale() {
  const scaleGroup = document.getElementById('gauge-markings');
  scaleGroup.innerHTML = '';
  for (let i = 0; i <= 10; i += 1) {
    const angle = (Math.PI * 1.2 * i) / 10 - Math.PI * 0.6;
    const x1 = 160 + Math.cos(angle) * 118;
    const y1 = 160 + Math.sin(angle) * 118;
    const x2 = 160 + Math.cos(angle) * 130;
    const y2 = 160 + Math.sin(angle) * 130;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', 'rgba(255,255,255,0.35)');
    line.setAttribute('stroke-width', i % 2 === 0 ? '3' : '1.5');
    scaleGroup.appendChild(line);
    if (i % 2 === 0) {
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      const labelX = 160 + Math.cos(angle) * 96;
      const labelY = 160 + Math.sin(angle) * 96 + 6;
      label.setAttribute('x', labelX);
      label.setAttribute('y', labelY);
      label.setAttribute('fill', 'rgba(255,255,255,0.55)');
      label.setAttribute('font-size', '12');
      label.setAttribute('text-anchor', 'middle');
      label.textContent = `${i * 20}`;
      scaleGroup.appendChild(label);
    }
  }
}

function setGaugeStage(stage) {
  if (gaugeStageText) {
    gaugeStageText.textContent = stage;
  }
}

function updateGauge(valueMbps) {
  const value = Number(valueMbps);
  if (gaugeValueText) {
    gaugeValueText.textContent = `${value.toFixed(2)} Mbps`;
  }
  const percent = Math.min(Math.max(value / 200, 0), 1);
  const angle = percent * 1.2 * Math.PI;
  const arcLength = gaugeCircumference * (percent * 0.333);

  gaugeArc.setAttribute('d', describeArc(160, 160, gaugeRadius, -126, -126 + percent * 192));
  const needleAngle = (Math.PI * 1.2 * percent) - Math.PI * 0.6;
  const needleX = 160 + Math.cos(needleAngle) * 120;
  const needleY = 160 + Math.sin(needleAngle) * 120;
  const needleLine = gaugeNeedle.querySelector('line');
  needleLine.setAttribute('x2', needleX);
  needleLine.setAttribute('y2', needleY);
}

function polarToCartesian(cx, cy, radius, angleInDegrees) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
}

function describeArc(x, y, radius, startAngle, endAngle) {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [`M ${start.x} ${start.y}`, `A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`].join(' ');
}

createGaugeScale();
updateGauge(0);
