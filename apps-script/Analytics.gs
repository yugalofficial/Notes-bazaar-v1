/**
 * NotesBazaar – Real-Time Analytics Engine (Analytics.gs)
 * Computes all metrics directly from actual Google Sheets rows (zero fabricated figures).
 */

function nbHandleGetAdminDashboard(token) {
  nbRequireAdmin(token);

  var products = nbReadAllRows('Products').map(function(p) { return nbSerializeProduct(p, true); });
  var orders = nbReadAllRows('Orders').map(nbSerializeOrder);
  var payments = nbReadAllRows('Payments');
  var users = nbReadAllRows('Users').map(nbSerializeUser);
  var downloads = nbReadAllRows('Downloads');
  var coupons = nbReadAllRows('Coupons');
  var campaigns = nbReadAllRows('Campaigns');
  var tickets = nbReadAllRows('SupportTickets');
  var auditLogs = nbReadAllRows('AuditLogs');
  var setup = validateNotesBazaarSetup();

  var grossSales = 0;
  var refundedAmount = 0;
  var paidCount = 0;
  var pendingCount = 0;
  var failedCount = 0;
  var refundedCount = 0;
  var salesByDay = {};
  var productRevenue = {};

  for (var i = 0; i < orders.length; i++) {
    var o = orders[i];
    if (o.status === 'paid') {
      paidCount++;
      grossSales += nbToNumber(o.amount, 0);
      var dayKey = String(o.created_at || '').substring(0, 10) || 'Unknown';
      salesByDay[dayKey] = (salesByDay[dayKey] || 0) + nbToNumber(o.amount, 0);
      productRevenue[o.product_id] = (productRevenue[o.product_id] || 0) + nbToNumber(o.amount, 0);
    } else if (o.status === 'pending') {
      pendingCount++;
    } else if (o.status === 'failed') {
      failedCount++;
    } else if (o.status === 'refunded') {
      refundedCount++;
      refundedAmount += nbToNumber(o.amount, 0);
    }
  }

  var netSales = Math.max(0, grossSales - refundedAmount);
  var dailySeries = Object.keys(salesByDay).sort().slice(-14).map(function(day) {
    return { date: day, revenue: salesByDay[day] };
  });

  orders.sort(function(a, b) {
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  var recentAudit = auditLogs.slice(-50).reverse().map(function(l) {
    return {
      id: String(l.log_id),
      userEmail: String(l.actor_email || ''),
      action: String(l.action || ''),
      details: String(l.details || ''),
      createdAt: String(l.created_at || '')
    };
  });

  return {
    metrics: {
      grossSales: grossSales,
      netSales: netSales,
      refundedAmount: refundedAmount,
      totalOrders: orders.length,
      paidOrders: paidCount,
      pendingOrders: pendingCount,
      failedOrders: failedCount,
      refundedOrders: refundedCount,
      totalCustomers: users.length,
      totalProducts: products.filter(function(p) { return !p.isArchived; }).length,
      totalDownloads: downloads.length,
      openTickets: tickets.filter(function(t) { return String(t.status) !== 'resolved'; }).length
    },
    dailySeries: dailySeries,
    productRevenue: productRevenue,
    products: products,
    orders: orders,
    payments: payments.slice(-100).reverse(),
    customers: users,
    coupons: coupons,
    campaigns: campaigns,
    tickets: tickets.reverse(),
    auditLogs: recentAudit,
    setup: setup
  };
}
