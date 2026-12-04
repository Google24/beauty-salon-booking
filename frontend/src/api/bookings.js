import { apiRequest } from './client'

export function joinWaitlist(data, token) {
  return apiRequest('/bookings/waitlist/', { method: 'POST', token, data })
}

export function getWaitlist(token, signal) {
  return apiRequest('/bookings/waitlist/', { token, signal })
}

export function getWaitlistSlots(id, token, signal) {
  return apiRequest(`/bookings/waitlist/${id}/slots/`, { token, signal })
}

export function confirmWaitlistSlot(id, slot, token) {
  return apiRequest(`/bookings/waitlist/${id}/confirm/`, {
    method: 'POST', token, data: { start_at: slot.start_at, workplace: slot.workplace_id },
  })
}

export function leaveWaitlist(id, token) {
  return apiRequest(`/bookings/waitlist/${id}/`, { method: 'DELETE', token })
}

export function getRescheduleSlots(id, date, token, signal) {
  const params = new URLSearchParams({ date })
  return apiRequest(`/bookings/bookings/${id}/reschedule/?${params}`, { token, signal })
}

export function rescheduleBooking(id, data, token) {
  return apiRequest(`/bookings/bookings/${id}/reschedule/`, { method: 'POST', token, data })
}

export function getSlots(masterId, serviceId, date, signal) {
  const params = new URLSearchParams({
    master: masterId,
    service: serviceId,
    date,
  })

  return apiRequest(`/bookings/slots/?${params.toString()}`, { signal })
}

export function createBooking(data, token) {
  return apiRequest('/bookings/bookings/', {
    method: 'POST',
    token,
    body: JSON.stringify(data),
  })
}

export function getMyBookings(token) {
  return apiRequest('/bookings/bookings/', { token })
}

export function getMasterBookings(token) {
  return apiRequest('/bookings/bookings/', { token })
}

export function createReview(bookingId, data, token) {
  return apiRequest(`/bookings/bookings/${bookingId}/review/`, {
    method: 'POST',
    token,
    body: JSON.stringify({ rating: data.rating, text: data.text }),
  })
}

export function cancelBooking(id, token) {
  return apiRequest(`/bookings/bookings/${id}/cancel/`, {
    method: 'POST',
    token,
  })
}

export function getPublicReviews(params = {}) {
  const search = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (value === '' || value === null || value === undefined) return
    search.set(key, String(value))
  })

  const query = search.toString()

  return apiRequest(`/bookings/public-reviews/${query ? `?${query}` : ''}`)
}
export function updateMasterBookingStatus(id, status, token) {
  return apiRequest(`/bookings/bookings/${id}/status/`, {
    method: 'PATCH',
    token,
    data: { status },
  })
}
