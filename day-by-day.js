/* Marcus: daily differences using the same land cells and cloud bits as Part 1. */
(() => {
  const svg = d3.select('#marcus-chart');
  const slider = document.querySelector('#marcus-hour');
  const left = document.querySelector('#marcus-city-left');
  const right = document.querySelector('#marcus-city-right');
  const play = document.querySelector('#marcus-play');
  const detail = document.querySelector('#marcus-detail');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const label = h => +h === 12 ? 'Noon' : `${h} AM`;
  const BLUE = '#2a78d6', ORANGE = '#eb6834', EPSILON = 1e-9;
  const x = d3.scaleLinear().domain([-100, 100]).range([90, 810]);
  const tooltip = document.createElement('div');
  tooltip.className = 'marcus-tooltip'; tooltip.hidden = true;
  tooltip.setAttribute('aria-hidden', 'true'); document.body.appendChild(tooltip);
  let timer = null, selected = null, current = [], rendered = false;
  function pause() {
    if (timer !== null) window.clearInterval(timer);
    timer = null; play.textContent = '▶';
    play.setAttribute('aria-label', 'Play morning comparison'); play.setAttribute('aria-pressed', 'false');
  }
  const hideTooltip = () => { tooltip.hidden = true; };
  window.addEventListener('scroll', hideTooltip, {passive: true});
  window.addEventListener('resize', hideTooltip);

  MarcusCloudData.load().then(data => {
    const places = [...data.places].sort((a, b) => b.box[0] - a.box[0]);
    for (const select of [left, right]) {
      for (const inland of [false, true]) {
        const group = document.createElement('optgroup');
        group.label = inland ? 'Inland comparison (optional)' : 'Coastal cities';
        places.filter(p => !!p.inland === inland).forEach(p => {
          const option = document.createElement('option');
          option.value = p.name; option.textContent = p.name; group.appendChild(option);
        });
        select.appendChild(group);
      }
    }
    left.value = 'San Francisco'; right.value = 'San Diego';
    left.disabled = right.disabled = slider.disabled = false;
    const axisTitle = svg.append('text').attr('x', 90).attr('y', 24).attr('font-size', 16);
    const leftTitle = svg.append('text').attr('x', 90).attr('y', 51).attr('font-size', 16).attr('fill', BLUE);
    const rightTitle = svg.append('text').attr('x', 810).attr('y', 51).attr('font-size', 16).attr('fill', ORANGE).attr('text-anchor', 'end');
    svg.append('g').attr('transform', 'translate(0,76)').call(d3.axisTop(x)
      .tickValues([-100,-50,0,50,100]).tickFormat(v => v > 0 ? `+${v}` : `${v}`))
      .call(g => g.select('.domain').remove()).selectAll('text').attr('font-size', 15);
    svg.append('g').selectAll('line').data([-100,-50,0,50,100]).join('line')
      .attr('x1', x).attr('x2', x).attr('y1', 90).attr('y2', 975)
      .attr('stroke', v => v === 0 ? '#65717a' : '#e7e5de').attr('stroke-width', v => v === 0 ? 1.5 : 1);
    const groups = svg.append('g').selectAll('g').data(data.dates).join('g')
      .attr('tabindex', 0).attr('role', 'button').attr('transform', (_, i) => `translate(0,${108 + i * 29})`)
      .style('cursor', 'pointer');
    groups.append('rect').attr('class', 'row-bg').attr('x', 25).attr('y', -14).attr('width', 810).attr('height', 28).attr('rx', 4).attr('fill', 'transparent');
    groups.append('text').attr('x', 72).attr('dy', '.35em').attr('text-anchor', 'end').attr('font-size', 16).text(d => `Jun ${+d.slice(-2)}`);
    groups.append('rect').attr('class', 'difference').attr('y', -7).attr('height', 14).attr('rx', 2);
    groups.append('circle').attr('class', 'tie').attr('r', 3).attr('cx', x(0)).attr('fill', '#65717a').attr('opacity', 0);
    groups.append('text').attr('class', 'missing').attr('x', x(0)).attr('text-anchor', 'middle').attr('dy', '.35em').attr('fill', '#65717a').text('×');

    function description(d) {
      const start = `June ${+d.date.slice(-2)}, ${label(slider.value)} PDT: `;
      if (!d.valid) return start + 'Missing observation for one or both cities; no difference calculated.';
      return start + `${left.value} ${d.a.toFixed(1)}%; ${right.value} ${d.b.toFixed(1)}%. ` +
        (Math.abs(d.diff) < EPSILON ? 'Equal cloud coverage.' : `${d.diff < 0 ? left.value : right.value} is cloudier by ${Math.abs(d.diff).toFixed(1)} percentage points.`);
    }
    function inspect(date) {
      selected = date;
      groups.select('.row-bg').attr('fill', d => d === selected ? '#edf1f5' : 'transparent');
      detail.textContent = description(current.find(d => d.date === date));
    }
    function showTooltip(event, date) {
      inspect(date); tooltip.textContent = detail.textContent; tooltip.hidden = false;
      const bounds = event.currentTarget.getBoundingClientRect(), box = tooltip.getBoundingClientRect();
      const px = ['focus', 'keydown'].includes(event.type) ? bounds.left + bounds.width / 2 : event.clientX;
      const py = ['focus', 'keydown'].includes(event.type) ? bounds.top : event.clientY;
      tooltip.style.left = `${Math.max(12, Math.min(px + 16, window.innerWidth - box.width - 12))}px`;
      tooltip.style.top = `${Math.max(12, Math.min(py + 16, window.innerHeight - box.height - 12))}px`;
    }
    groups.on('mouseenter mousemove focus click', showTooltip).on('mouseleave blur', hideTooltip)
      .on('keydown', (event, date) => {
        if (event.key === 'Escape') hideTooltip();
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showTooltip(event, date); }
      });

    function update() {
      const hour = +slider.value;
      for (const option of left.options) option.disabled = option.value === right.value;
      for (const option of right.options) option.disabled = option.value === left.value;
      current = data.dates.map(date => {
        const a = data.coverage(left.value, date, hour), b = data.coverage(right.value, date, hour);
        const valid = Number.isFinite(a) && Number.isFinite(b);
        const diff = valid ? b - a : null;
        return {date, a, b, valid, diff: valid && Math.abs(diff) < EPSILON ? 0 : diff};
      });
      const valid = current.filter(d => d.valid), byDate = new Map(current.map(d => [d.date, d]));
      const aDays = valid.filter(d => d.diff < 0).length, bDays = valid.filter(d => d.diff > 0).length;
      const aMean = d3.mean(valid, d => d.a), bMean = d3.mean(valid, d => d.b);
      document.querySelector('#marcus-hour-label').textContent = label(hour);
      slider.setAttribute('aria-valuetext', `${label(hour)} PDT`);
      document.querySelector('#marcus-legend-left').textContent = `${left.value} cloudier`;
      document.querySelector('#marcus-legend-right').textContent = `${right.value} cloudier`;
      for (const [side, city, days, mean] of [['left', left.value, aDays, aMean], ['right', right.value, bDays, bMean]]) {
        document.querySelector(`#marcus-name-${side}`).textContent = city;
        document.querySelector(`#marcus-count-${side}`).textContent = days;
        document.querySelector(`#marcus-total-${side}`).textContent = valid.length;
        document.querySelector(`#marcus-mean-${side}`).textContent = mean == null ? '—' : `${mean.toFixed(1)}%`;
      }
      document.querySelector('#marcus-count-note').textContent = `${label(hour)} PDT · ${valid.length} days compared · ${valid.length-aDays-bDays} ties${valid.length < 30 ? ` · ${30-valid.length} missing` : ''}.`;
      let insight;
      if (!valid.length) insight = 'No paired observations are available for this comparison.';
      else {
        const name = city => ({'San Francisco': 'SF', 'San Diego': 'SD'}[city] || city);
        const dayCount = n => `${n} ${n === 1 ? 'day' : 'days'}`;
        const ties = valid.length - aDays - bDays;
        insight = `At ${label(hour).toLowerCase()}, ${name(left.value)} was cloudier than ${name(right.value)} on ${dayCount(aDays)}, while ${name(right.value)} was cloudier on ${dayCount(bDays)}. ` +
          (ties ? `The other ${dayCount(ties)} had equal coverage.` : 'There were no ties.');
      }
      document.querySelector('#marcus-insight').textContent = insight;
      document.querySelector('#marcus-missing-note').hidden = valid.length === 30;
      const duration = rendered && !motion.matches ? 350 : 0;
      groups.select('.difference').interrupt().transition().duration(duration).ease(d3.easeCubicOut)
        .attr('x', date => x(Math.min(0, byDate.get(date).diff ?? 0)))
        .attr('width', date => Math.abs(x(byDate.get(date).diff ?? 0) - x(0)))
        .attr('fill', date => byDate.get(date).diff < 0 ? BLUE : ORANGE);
      groups.select('.tie').interrupt().transition().duration(duration)
        .attr('opacity', date => byDate.get(date).valid && byDate.get(date).diff === 0 ? 1 : 0);
      groups.select('.missing').attr('visibility', date => byDate.get(date).valid ? 'hidden' : 'visible');
      groups.attr('aria-label', date => description(byDate.get(date)));
      axisTitle.text('Cloud-cover difference (percentage points)');
      leftTitle.text(`← ${left.value} cloudier`); rightTitle.text(`${right.value} cloudier →`);
      svg.attr('aria-label', `Daily ${right.value} minus ${left.value} cloud coverage at ${label(hour)} PDT`);
      rendered = true;
      if (selected) inspect(selected);
      if (!tooltip.hidden && selected) tooltip.textContent = description(byDate.get(selected));
    }
    function choose(event) {
      pause(); hideTooltip();
      if (left.value === right.value) {
        const other = event.target === left ? right : left;
        other.value = places.find(p => p.name !== event.target.value).name;
      }
      update();
    }
    left.addEventListener('change', choose); right.addEventListener('change', choose);
    slider.addEventListener('input', () => { pause(); hideTooltip(); update(); });
    motion.addEventListener('change', () => { pause(); update(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    play.disabled = false;
    play.addEventListener('click', () => {
      if (timer !== null) { pause(); return; }
      hideTooltip();
      if (+slider.value >= 12) { slider.value = 6; update(); }
      play.textContent = '❚❚'; play.setAttribute('aria-label', 'Pause morning comparison'); play.setAttribute('aria-pressed', 'true');
      timer = window.setInterval(() => {
        slider.value = Math.min(12, +slider.value + 1); update();
        if (+slider.value === 12) pause();
      }, 1100);
    });
    update();
  }).catch(error => {
    pause(); play.disabled = left.disabled = right.disabled = slider.disabled = true;
    document.querySelector('#marcus-error').textContent = `Could not load daily comparison: ${error.message}. Serve the project through a local web server.`;
  });
})();
