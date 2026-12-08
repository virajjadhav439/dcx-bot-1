const { postPrivate } = require("./client");

async function setPositionMarginType(pair, marginType = "isolated") {
  if (!["isolated", "crossed"].includes(marginType)) throw new Error("Margin type must be isolated or crossed");
  const result = await postPrivate("/exchange/v1/derivatives/futures/positions/margin_type", {
    timestamp: Date.now(),
    pair,
    margin_type: marginType
  });
  return result.data;
}

async function createFuturesOrder({
  side, pair, orderType, price, totalQuantity, leverage,
  marginCurrency = "INR", positionMarginType = "isolated",
  timeInForce = "good_till_cancel"
}) {
  if (!["buy", "sell"].includes(side)) throw new Error("side must be buy or sell");
  if (!["market_order", "limit_order"].includes(orderType)) throw new Error("orderType must be market_order or limit_order");
  if (orderType === "limit_order" && !(Number(price) > 0)) throw new Error("A positive price is required for limit orders");
  if (!(Number(totalQuantity) > 0)) throw new Error("totalQuantity must be positive");
  const order = {
    side,
    pair,
    order_type: orderType,
    price: orderType === "market_order" ? null : String(price),
    stop_price: null,
    total_quantity: Number(totalQuantity),
    leverage: Number(leverage),
    notification: "no_notification",
    margin_currency_short_name: marginCurrency,
    position_margin_type: positionMarginType
  };
  if (orderType === "limit_order") order.time_in_force = timeInForce;
  const result = await postPrivate("/exchange/v1/derivatives/futures/orders/create", {
    timestamp: Date.now(),
    order
  });
  return result.data;
}

async function createPositionTpsl({ positionId, stopLossPrice, takeProfitPrice }) {
  const body = {
    timestamp: Date.now(),
    id: positionId,
    take_profit: {
      stop_price: String(takeProfitPrice),
      order_type: "take_profit_market"
    },
    stop_loss: {
      stop_price: String(stopLossPrice),
      order_type: "stop_market"
    }
  };
  const result = await postPrivate("/exchange/v1/derivatives/futures/positions/create_tpsl", body);
  return result.data;
}

async function cancelOrder(orderId) {
  const result = await postPrivate("/exchange/v1/derivatives/futures/orders/cancel", {
    timestamp: Date.now(),
    id: orderId
  });
  return result.data;
}

module.exports = { setPositionMarginType, createFuturesOrder, createPositionTpsl, cancelOrder };
