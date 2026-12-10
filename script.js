d3.csv("data/anime_clean.csv", d => ({
  title: d.Title,
  score: +d.Score,
  votes: +d.Vote,
  popularity: +d.Popularity,
  episodes: +d.Episodes,
  year: +d.Year,
  source: d.Source,
  studio: d.Studio,
  rating: d.Rating
})).then(init).catch(err => {
  console.error(err);
  document.getElementById("status").textContent =
    "Could not load data. Open the page through a web server (Live Server or GitHub Pages).";
});

function init(data) {
  document.getElementById("status").textContent = `${data.length} anime loaded.`;

  // Keep the 6 most common sources; group everything else as "Other"
  const counts = d3.rollup(data, v => v.length, d => d.source);
  const topSources = Array.from(counts)
    .filter(([name]) => name !== "Other")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(d => d[0]);
  data.forEach(d => {
    d.sourceGroup = topSources.includes(d.source) ? d.source : "Other";
  });
  const sourceOrder = [...topSources, "Other"];

  // One color scale shared by every chart so colors always match
  const color = d3.scaleOrdinal()
    .domain(sourceOrder)
    .range(d3.schemeTableau10.slice(0, sourceOrder.length));

  // Shared filter state: the bar charts write to it, the other charts read it
  const state = { source: null, studio: null };
  const anyFilter = () => state.source !== null || state.studio !== null;
  const isActive = d =>
    (state.source === null || d.sourceGroup === state.source) &&
    (state.studio === null || d.studio === state.studio);

  const scatter = drawScatter(data, sourceOrder, color, anyFilter, isActive);
  const years = drawYears(data, anyFilter, isActive);
  const refresh = () => { scatter.update(); years.update(); };

  drawBars(data, color, name => { state.source = name; refresh(); });
  drawStudios(data, name => { state.studio = name; refresh(); });
}

/* ---------------- Scatterplot: votes vs score ---------------- */
function drawScatter(data, sourceOrder, color, anyFilter, isActive) {
  const margin = { top: 20, right: 130, bottom: 60, left: 60 };
  const width = 760 - margin.left - margin.right;
  const height = 520 - margin.top - margin.bottom;

  const svg = d3.select("#scatter")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLog()
    .domain(d3.extent(data, d => d.votes))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d.score))
    .nice()
    .range([height, 0]);

  svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(8, "~s"));
  svg.append("g")
    .call(d3.axisLeft(y));

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height + 45)
    .attr("text-anchor", "middle")
    .text("Number of user votes (log scale, more votes = more popular)");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -45)
    .attr("text-anchor", "middle")
    .text("Score (out of 10)");

  const tooltip = d3.select("body")
    .append("div")
    .attr("class", "tooltip");

  const baseOpacity = d => !anyFilter() ? 0.6 : (isActive(d) ? 0.9 : 0.06);
  const baseRadius = d => anyFilter() && isActive(d) ? 4.5 : 3.5;

  const circles = svg.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.votes))
    .attr("cy", d => y(d.score))
    .attr("r", baseRadius)
    .attr("fill", d => color(d.sourceGroup))
    .attr("opacity", baseOpacity)
    .on("mouseover", function (event, d) {
      d3.select(this).attr("r", 7).attr("opacity", 1).attr("stroke", "black");
      tooltip
        .style("opacity", 1)
        .html(
          `<strong>${d.title}</strong><br>` +
          `Score: ${d.score}<br>` +
          `Votes: ${d.votes.toLocaleString()}<br>` +
          `Year: ${d.year}<br>` +
          `Studio: ${d.studio}<br>` +
          `Source: ${d.source}`
        );
    })
    .on("mousemove", function (event) {
      tooltip
        .style("left", (event.pageX + 12) + "px")
        .style("top", (event.pageY + 12) + "px");
    })
    .on("mouseout", function (event, d) {
      d3.select(this)
        .attr("r", baseRadius(d))
        .attr("opacity", baseOpacity(d))
        .attr("stroke", null);
      tooltip.style("opacity", 0);
    });

  // Legend
  const legend = svg.append("g")
    .attr("transform", `translate(${width + 20}, 0)`);
  legend.append("text")
    .attr("y", -4)
    .attr("font-weight", "bold")
    .text("Source");
  sourceOrder.forEach((name, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0, ${i * 22 + 14})`);
    row.append("circle").attr("r", 6).attr("fill", color(name));
    row.append("text").attr("x", 14).attr("y", 4).text(name);
  });

  function update() {
    circles
      .transition().duration(250)
      .attr("opacity", baseOpacity)
      .attr("r", baseRadius);
    if (anyFilter()) circles.filter(isActive).raise();
  }

  return { update };
}

/* ---------------- Line chart: titles per year ---------------- */
function drawYears(data, anyFilter, isActive) {
  const margin = { top: 15, right: 20, bottom: 45, left: 50 };
  const width = 760 - margin.left - margin.right;
  const height = 220 - margin.top - margin.bottom;

  const years = d3.range(d3.min(data, d => d.year), d3.max(data, d => d.year) + 1);
  const countsFor = rows => {
    const m = d3.rollup(rows, v => v.length, d => d.year);
    return years.map(yr => ({ year: yr, n: m.get(yr) || 0 }));
  };
  const all = countsFor(data);

  const svg = d3.select("#years")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain(d3.extent(years))
    .range([0, width]);
  const y = d3.scaleLinear()
    .domain([0, d3.max(all, d => d.n)])
    .nice()
    .range([height, 0]);

  svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(10, "d"));
  svg.append("g")
    .call(d3.axisLeft(y).ticks(5));

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height + 38)
    .attr("text-anchor", "middle")
    .text("Year first aired");
  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -38)
    .attr("text-anchor", "middle")
    .text("Number of titles");

  const line = d3.line()
    .x(d => x(d.year))
    .y(d => y(d.n));

  svg.append("path")
    .datum(all)
    .attr("fill", "none")
    .attr("stroke", "#aaa")
    .attr("stroke-width", 2)
    .attr("d", line);

  const filtered = svg.append("path")
    .attr("fill", "none")
    .attr("stroke", "#e15759")
    .attr("stroke-width", 2.5)
    .attr("opacity", 0);

  // Small legend
  const lg = svg.append("g").attr("transform", `translate(${width - 170}, 0)`);
  lg.append("line").attr("x1", 0).attr("x2", 18).attr("y1", 0).attr("y2", 0)
    .attr("stroke", "#aaa").attr("stroke-width", 2);
  lg.append("text").attr("x", 24).attr("y", 4).style("font-size", "12px").text("All titles");
  lg.append("line").attr("x1", 0).attr("x2", 18).attr("y1", 18).attr("y2", 18)
    .attr("stroke", "#e15759").attr("stroke-width", 2.5);
  lg.append("text").attr("x", 24).attr("y", 22).style("font-size", "12px").text("Current selection");

  function update() {
    if (!anyFilter()) {
      filtered.transition().duration(250).attr("opacity", 0);
      return;
    }
    filtered
      .attr("d", line(countsFor(data.filter(isActive))))
      .transition().duration(250)
      .attr("opacity", 1);
  }

  return { update };
}

/* ---------------- Bar chart: average score by source ---------------- */
function drawBars(data, color, onSelect) {
  const margin = { top: 10, right: 110, bottom: 50, left: 110 };
  const width = 520 - margin.left - margin.right;
  const height = 280 - margin.top - margin.bottom;

  const stats = Array.from(
    d3.rollup(
      data,
      v => ({ avg: d3.mean(v, d => d.score), n: v.length }),
      d => d.sourceGroup
    ),
    ([name, s]) => ({ name, avg: s.avg, n: s.n })
  ).sort((a, b) => b.avg - a.avg);

  let selected = null;

  const svg = d3.select("#bars")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // Bars start at 0 so their lengths are honest
  const x = d3.scaleLinear().domain([0, 10]).range([0, width]);
  const y = d3.scaleBand()
    .domain(stats.map(d => d.name))
    .range([0, height])
    .padding(0.25);

  svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5));
  svg.append("g")
    .call(d3.axisLeft(y));

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height + 40)
    .attr("text-anchor", "middle")
    .text("Average score (out of 10)");

  const bars = svg.selectAll("rect")
    .data(stats)
    .join("rect")
    .attr("x", 0)
    .attr("y", d => y(d.name))
    .attr("width", d => x(d.avg))
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.name))
    .style("cursor", "pointer")
    .on("click", (event, d) => {
      selected = (selected === d.name) ? null : d.name;
      bars.transition().duration(250)
        .attr("opacity", b => selected === null || b.name === selected ? 1 : 0.3);
      onSelect(selected);
    });

  svg.selectAll(".label")
    .data(stats)
    .join("text")
    .attr("class", "label")
    .attr("x", d => x(d.avg) + 6)
    .attr("y", d => y(d.name) + y.bandwidth() / 2 + 4)
    .style("font-size", "12px")
    .text(d => `${d.avg.toFixed(2)} (n=${d.n})`);
}

/* ---------------- Bar chart: top studios ---------------- */
function drawStudios(data, onSelect) {
  const margin = { top: 10, right: 70, bottom: 50, left: 140 };
  const width = 560 - margin.left - margin.right;
  const height = 320 - margin.top - margin.bottom;
  const BASE = "#4e79a7";

  const byStudio = Array.from(
    d3.group(data.filter(d => d.studio !== "None found"), d => d.studio),
    ([name, rows]) => ({ name, rows })
  );

  const compact = d3.format(".3~s");
  const metrics = {
    top500: {
      label: "Number of titles in the top 500 most popular",
      minTitles: 1,
      value: rows => rows.filter(d => d.popularity <= 500).length,
      fmt: d3.format(",d")
    },
    totalVotes: {
      label: "Total user votes across all titles",
      minTitles: 1,
      value: rows => d3.sum(rows, d => d.votes),
      fmt: compact
    },
    avgVotes: {
      label: "Average votes per title (studios with 5+ titles)",
      minTitles: 5,
      value: rows => d3.mean(rows, d => d.votes),
      fmt: compact
    }
  };

  let selected = null;

  const svg = d3.select("#studios")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().range([0, width]);
  const y = d3.scaleBand().range([0, height]).padding(0.25);

  const xAxisG = svg.append("g").attr("transform", `translate(0,${height})`);
  const yAxisG = svg.append("g");
  const xLabel = svg.append("text")
    .attr("x", width / 2)
    .attr("y", height + 40)
    .attr("text-anchor", "middle");

  const barOpacity = d => selected === null || d.name === selected ? 1 : 0.3;

  function update(key) {
    const m = metrics[key];

    const top = byStudio
      .filter(s => s.rows.length >= m.minTitles)
      .map(s => ({ name: s.name, value: m.value(s.rows), n: s.rows.length }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    x.domain([0, d3.max(top, d => d.value)]).nice();
    y.domain(top.map(d => d.name));

    xAxisG.transition().duration(400).call(d3.axisBottom(x).ticks(5, "~s"));
    yAxisG.transition().duration(400).call(d3.axisLeft(y));
    xLabel.text(m.label);

    svg.selectAll("rect.bar")
      .data(top, d => d.name)
      .join(
        enter => enter.append("rect")
          .attr("class", "bar")
          .attr("x", 0)
          .attr("y", d => y(d.name))
          .attr("height", y.bandwidth())
          .attr("width", 0)
          .attr("fill", BASE),
        update => update,
        exit => exit.remove()
      )
      .style("cursor", "pointer")
      .on("click", (event, d) => {
        selected = (selected === d.name) ? null : d.name;
        svg.selectAll("rect.bar").transition().duration(250).attr("opacity", barOpacity);
        onSelect(selected);
      })
      .transition().duration(400)
      .attr("y", d => y(d.name))
      .attr("height", y.bandwidth())
      .attr("width", d => x(d.value))
      .attr("opacity", barOpacity);

    svg.selectAll(".vlabel").remove();
    svg.selectAll(".vlabel")
      .data(top)
      .join("text")
      .attr("class", "vlabel")
      .attr("x", d => x(d.value) + 6)
      .attr("y", d => y(d.name) + y.bandwidth() / 2 + 4)
      .style("font-size", "12px")
      .text(d => m.fmt(d.value));
  }

  d3.select("#studio-metric").on("change", function () {
    selected = null;
    onSelect(null);
    update(this.value);
  });

  update("top500");
}
