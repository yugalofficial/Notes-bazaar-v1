/**
 * NotesBazaar – Customer Orders & Support Tickets Service (Orders.gs)
 */

function nbSerializeOrder(r) {
  return {
    id: String(r.order_id),
    razorpay_order_id: String(r.razorpay_order_id || ''),
    uid: String(r.user_id || ''),
    user_email: String(r.user_email || ''),
    product_id: String(r.product_id || ''),
    product_title: String(r.product_title || ''),
    subtotal: nbToNumber(r.subtotal, 0),
    discount_amount: nbToNumber(r.discount_amount, 0),
    amount: nbToNumber(r.amount, 0),
    currency: String(r.currency || 'INR'),
    coupon_code: String(r.coupon_code || ''),
    status: String(r.status || 'pending'),
    delivery_status: String(r.delivery_status || 'pending'),
    payment_id: String(r.payment_id || ''),
    payment_method: String(r.payment_method || ''),
    provider: String(r.provider || 'razorpay'),
    verified_by_server: nbToBoolean(r.verified_by_server),
    refund_id: String(r.refund_id || ''),
    refund_reason: String(r.refund_reason || ''),
    created_at: String(r.created_at || ''),
    updated_at: String(r.updated_at || '')
  };
}

function nbHandleGetMyOrders(token) {
  var userRow = nbRequireAuth(token);
  var email = String(userRow.email).toLowerCase();
  var rows = nbReadAllRows('Orders').filter(function(r) {
    return String(r.user_email || '').toLowerCase() === email;
  });
  var orders = rows.map(nbSerializeOrder);
  orders.sort(function(a, b) {
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  return { orders: orders };
}

function nbHandleCreateSupportTicket(token, payload) {
  var userRow = token ? nbAuthenticateRequest(token) : null;
  var email = nbSanitizeEmail(payload.email || (userRow ? userRow.email : ''));
  var name = nbSanitizeString(payload.name || (userRow ? userRow.display_name : ''), 80);
  var subject = nbSanitizeString(payload.subject || '', 160);
  var message = nbSanitizeString(payload.message || '', 2000);
  var orderId = nbSanitizeString(payload.orderId || '', 80);
  var category = nbSanitizeString(payload.category || 'general', 40);

  if (!email) throw new Error('Valid email address is required.');
  if (!subject || !message) throw new Error('Subject and message are required.');
  if (!nbCheckRateLimit('ticket:' + email, 6, 600)) {
    throw new Error('Too many support requests in a short time. Please wait before submitting another.');
  }

  var ticketId = nbGenerateId('TKT');
  var now = nbNowIso();
  nbAppendRow('SupportTickets', {
    ticket_id: ticketId,
    user_id: userRow ? userRow.user_id : '',
    name: name || email.split('@')[0],
    email: email,
    category: category,
    order_id: orderId,
    subject: subject,
    message: message,
    status: 'open',
    admin_reply: '',
    created_at: now,
    updated_at: now
  });

  nbLogAudit(email, userRow ? (userRow.role || 'user') : 'guest', 'SUPPORT_TICKET_CREATED', 'SupportTicket', ticketId, subject);

  return {
    ticket: {
      id: ticketId,
      name: name || email.split('@')[0],
      email: email,
      category: category,
      orderId: orderId,
      subject: subject,
      message: message,
      status: 'open',
      created_at: now
    }
  };
}

function nbHandleGetMyTickets(token) {
  var userRow = nbRequireAuth(token);
  var email = String(userRow.email).toLowerCase();
  var tickets = nbReadAllRows('SupportTickets')
    .filter(function(t) { return String(t.email || '').toLowerCase() === email; })
    .map(function(t) {
      return {
        id: String(t.ticket_id),
        name: String(t.name || ''),
        email: String(t.email || ''),
        category: String(t.category || 'general'),
        orderId: String(t.order_id || ''),
        subject: String(t.subject || ''),
        message: String(t.message || ''),
        status: String(t.status || 'open'),
        adminReply: String(t.admin_reply || ''),
        created_at: String(t.created_at || ''),
        updated_at: String(t.updated_at || '')
      };
    });
  tickets.sort(function(a, b) {
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  return { tickets: tickets };
}
