import {afterEach, expect, test, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import SubscriptionPreferences from '../app/components/SubscriptionPreferences';
import CustomerStatusSms from '../app/components/CustomerStatusSms';

afterEach(cleanup);

test('preferences require consent, can be revoked, and never activate telecom service', async () => {
  let state = {preferences: {fashion_notifications: false, tailoring_updates: false, consent: false, frequency: 'monthly'}, operator_status: null};
  const api = vi.fn(async (path: string, method = 'GET', body?: any) => {
    expect(path).toBe('/applink/subscription/preferences');
    if (method === 'PUT') state = {...state, preferences: body};
    return state;
  });
  render(<SubscriptionPreferences token="fixture" api={api}/>);
  await screen.findByText('Operator subscription: Not verified');
  fireEvent.click(screen.getByLabelText('Fashion notifications'));
  const save = screen.getByRole('button', {name: 'Save notification preferences'}) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText('I consent to these notification preferences.'));
  fireEvent.click(save);
  await screen.findByText('Preferences saved. No subscription was activated.');
  fireEvent.click(screen.getByLabelText('Fashion notifications'));
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  await waitFor(() => expect(state.preferences.consent).toBe(false));
  expect(state.preferences.fashion_notifications).toBe(false);
});

test('customer SMS needs preview consent and disables repeat sends for a status', async () => {
  const history: any[] = [];
  const api = vi.fn(async (path: string, method = 'GET', body?: any) => {
    if (method === 'POST') {
      expect(body).toEqual({phone: '+8801912345678', message: 'Order ready.', consent: true, approved: true});
      history.push({id: 'n1', phase: 'ready', status: 'accepted'});
    }
    return {preview: {phase: 'ready', message: 'Order ready.'}, history};
  });
  render(<CustomerStatusSms id="r1" canSend api={api}/>);
  fireEvent.click(screen.getByText('Customer status SMS'));
  fireEvent.click(screen.getByRole('button', {name: 'Review customer update'}));
  await screen.findByText('Order ready.');
  const send = screen.getByRole('button', {name: 'Send approved customer update'}) as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Customer mobile number'), {target: {value: '+8801912345678'}});
  fireEvent.click(screen.getByLabelText(/I have the customer's consent/));
  fireEvent.click(send);
  await screen.findByText('ready: SMS accepted');
  expect(send.disabled).toBe(true);
  expect(api.mock.calls.filter(([,method]) => method === 'POST')).toHaveLength(1);
});
