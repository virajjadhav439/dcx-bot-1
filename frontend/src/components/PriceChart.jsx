import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { createChart, CandlestickSeries, LineSeries } from "lightweight-charts";
import { emaSeries } from "../lib/indicators";

const PriceChart = forwardRef(function PriceChart({ candles = [], height = 360 }, ref) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const candleRef = useRef(null);
  const ema12Ref = useRef(null);
  const ema200Ref = useRef(null);

  useImperativeHandle(ref, () => ({
    takeScreenshotDataUrl() {
      const canvas = chartRef.current?.takeScreenshot?.();
      return canvas?.toDataURL ? canvas.toDataURL("image/png") : null;
    }
  }), []);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const chart = createChart(containerRef.current, {
      height,
      layout: { background: { color: "#0b120e" }, textColor: "#9ba99f", attributionLogo: false },
      grid: { vertLines: { color: "#18221c" }, horzLines: { color: "#18221c" } },
      rightPriceScale: { borderColor: "#26332b" },
      timeScale: { borderColor: "#26332b", timeVisible: true, secondsVisible: false },
      crosshair: { mode: 1 },
      localization: { locale: "en-IN" }
    });
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#75e063", downColor: "#f06b72", borderUpColor: "#75e063", borderDownColor: "#f06b72",
      wickUpColor: "#75e063", wickDownColor: "#f06b72", priceLineVisible: true
    });
    const ema12Series = chart.addSeries(LineSeries, { color: "#e3be65", lineWidth: 1, title: "EMA 12", priceLineVisible: false, lastValueVisible: true });
    const ema200Series = chart.addSeries(LineSeries, { color: "#75a9f7", lineWidth: 1, title: "EMA 200", priceLineVisible: false, lastValueVisible: true });
    chartRef.current = chart;
    candleRef.current = candleSeries;
    ema12Ref.current = ema12Series;
    ema200Ref.current = ema200Series;

    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry && chartRef.current) chartRef.current.applyOptions({ width: Math.max(320, Math.floor(entry.contentRect.width)) });
    });
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      ema12Ref.current = null;
      ema200Ref.current = null;
    };
  }, [height]);

  useEffect(() => {
    if (!candleRef.current || !Array.isArray(candles)) return;
    const valid = candles.filter(c => Number.isFinite(Number(c.time)) && [c.open, c.high, c.low, c.close].every(v => Number.isFinite(Number(v))))
      .map(c => ({ time: Number(c.time), open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close) }))
      .sort((a, b) => a.time - b.time);
    if (!valid.length) {
      candleRef.current.setData([]);
      ema12Ref.current?.setData([]);
      ema200Ref.current?.setData([]);
      return;
    }
    candleRef.current.setData(valid);
    ema12Ref.current?.setData(emaSeries(valid, 12));
    ema200Ref.current?.setData(valid.length >= 200 ? emaSeries(valid, 200) : []);
    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  return <div className="chart-shell"><div ref={containerRef} className="chart-container" /><div className="chart-legend"><span><i className="legend-dot ema12" />EMA 12</span><span><i className="legend-dot ema200" />EMA 200</span><span className="chart-hint">Live stream + REST recovery</span></div></div>;
});

export default PriceChart;
