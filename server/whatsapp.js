// Optional adapter for approved WhatsApp Cloud API templates. The caller must obtain opt-in
// and persist the returned message ID, then use Meta delivery webhooks to confirm delivery.
export async function submitTemplate({
  phoneNumberId,
  accessToken,
  version,
  to,
  name,
  language = 'en',
  components = [],
}) {
  if (!/^v\d+\.\d+$/.test(version) || !/^\d+$/.test(phoneNumberId) || !/^\d{8,15}$/.test(to))
    throw Error('Invalid WhatsApp configuration.')
  const response = await fetch('https://graph.facebook.com/' + version + '/' + phoneNumberId + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name, language: { code: language }, components },
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error('WhatsApp API rejected the message (' + response.status + ').')
  const result = await response.json()
  const id = result.messages?.[0]?.id
  if (!id) throw Error('WhatsApp API did not return a message ID.')
  return { id, status: 'submitted' }
}
