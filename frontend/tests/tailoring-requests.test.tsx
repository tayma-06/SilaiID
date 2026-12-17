// Component contract tests use explicit API mocks. They are NOT live SMS evidence.
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import TailoringRequests,{PhoneVerification} from '../app/components/TailoringRequests';

afterEach(()=>{cleanup();vi.restoreAllMocks()});
const design={id:'design-1',status:'Ready',versions:[{version:1}]};

function mockApi(canSend=false){
 let requests:any[]=[];
 const api=vi.fn(async(path:string,method='GET',body?:any)=>{
  if(path==='/sms/status')return {can_send:canSend,reason:canSend?'Configured; unverified.':'Live SMS disabled.'};
  if(path==='/tailoring-requests')return requests;
  if(path.endsWith('/tailoring-requests')&&method==='POST'){
   requests=[{id:'request-1',design_id:design.id,version:1,phone:body.phone,reference:'ABC123',message:'Approved summary only',status:'awaiting_approval',created:new Date().toISOString()}];return requests[0];
  }
  if(path.endsWith('/send')){requests=requests.map(r=>({...r,status:'accepted',provider_code:'S1000'}));return requests[0]}
  throw Error('Unexpected test API call '+path);
 });
 return api;
}

test('request creation requires sharing consent, previews SMS, and cannot send when disabled',async()=>{
 const api=mockApi();render(<TailoringRequests design={design} token="fixture-session" api={api}/>);
 await screen.findByText('Live SMS disabled.');
 const create=screen.getByRole('button',{name:'Create tailoring request (no SMS yet)'});
 expect((create as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Tailor phone number'),{target:{value:'+8801912345678'}});
 fireEvent.click(screen.getByLabelText(/I approve sharing this confirmed/));fireEvent.click(create);
 await screen.findByText('Approved summary only');
 fireEvent.click(screen.getByLabelText(/I approve this exact SMS/));
 expect((screen.getByRole('button',{name:'Send approved Applink SMS'}) as HTMLButtonElement).disabled).toBe(true);
 expect(api.mock.calls.filter(([p])=>p.endsWith('/send'))).toHaveLength(0);
});

test('mocked acceptance stays distinct from delivery and tailor response',async()=>{
 const api=mockApi(true);render(<TailoringRequests design={design} token="fixture-session" api={api}/>);
 await screen.findByText('Configured; unverified.');
 fireEvent.change(screen.getByLabelText('Tailor phone number'),{target:{value:'+8801912345678'}});
 fireEvent.click(screen.getByLabelText(/I approve sharing this confirmed/));
 fireEvent.click(screen.getByRole('button',{name:'Create tailoring request (no SMS yet)'}));
 await screen.findByText('Approved summary only');
 const send=screen.getByRole('button',{name:'Send approved Applink SMS'});
 expect((send as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByLabelText(/I approve this exact SMS/));fireEvent.click(send);
 await screen.findByText('SMS: accepted (S1000)');
 expect(screen.getByText('Tailor response: Not received')).toBeTruthy();
 expect(api.mock.calls.filter(([p])=>p.endsWith('/send'))).toHaveLength(1);
 expect(screen.queryByText('SMS: delivered')).toBeNull();
});

test('phone verification shows disabled interface and never requests OTP',async()=>{
 const api=vi.fn(async()=>({enabled:false,reason:'Subscription-linked OTP is disabled.'}));
 render(<PhoneVerification token="fixture-session" api={api}/>);
 await screen.findByText('Subscription-linked OTP is disabled.');
 expect((screen.getByRole('button',{name:'Request verification code (disabled)'}) as HTMLButtonElement).disabled).toBe(true);
 await waitFor(()=>expect(api.mock.calls).toHaveLength(1));
});

test('Bangla is selectable only when Unicode SMS is enabled and the part count is shown',async()=>{
 const api=vi.fn(async(path:string,method='GET',body?:any)=>{
  if(path==='/sms/status')return {can_send:false,reason:'Live SMS disabled.',unicode_enabled:true};
  if(path==='/tailoring-requests')return method==='GET'&&api.mock.calls.some(([p,m])=>p.endsWith('/tailoring-requests')&&m==='POST')?[{id:'r',design_id:design.id,version:1,phone:'+8801912345678',reference:'R',message:'silaiD দর্জি অনুরোধ',language:'bn',sms_parts:2,status:'awaiting_approval',created:new Date().toISOString()}]:[];
  if(path.endsWith('/tailoring-requests')&&method==='POST'){expect(body.language).toBe('bn');return {}}
  throw Error('Unexpected '+path);
 });
 render(<TailoringRequests design={design} token="fixture-session" api={api}/>);
 await screen.findByText('Live SMS disabled.');
 const option=screen.getByRole('option',{name:/বাংলা/}) as HTMLOptionElement;
 expect(option.disabled).toBe(false);
 fireEvent.change(screen.getByLabelText('SMS language'),{target:{value:'bn'}});
 fireEvent.change(screen.getByLabelText('Tailor phone number'),{target:{value:'+8801912345678'}});
 fireEvent.click(screen.getByLabelText(/I approve sharing this confirmed/));
 fireEvent.click(screen.getByRole('button',{name:'Create tailoring request (no SMS yet)'}));
 await screen.findByText('silaiD দর্জি অনুরোধ');
 expect(screen.getByText(/2 SMS parts/)).toBeTruthy();
});

test('Bangla option is disabled by default',async()=>{
 const api=mockApi();render(<TailoringRequests design={design} token="fixture-session" api={api}/>);
 await screen.findByText('Live SMS disabled.');
 expect((screen.getByRole('option',{name:/বাংলা/}) as HTMLOptionElement).disabled).toBe(true);
});

test('optional brief payment confirms OTP without blocking SMS',async()=>{
 let payment:any=null;
 const req=()=>[{id:'request-1',design_id:design.id,version:1,phone:'+8801912345678',reference:'ABC',message:'Approved summary only',status:'awaiting_approval',payment,created:new Date().toISOString()}];
 const api=vi.fn(async(path:string,method='GET',body?:any)=>{
  if(path==='/sms/status')return {can_send:true,reason:'Configured; unverified.',caas:{enabled:true,brief_payments_enabled:true,can_charge:true,price:'5.00'}};
  if(path==='/tailoring-requests')return req();
  if(path.endsWith('/payment')){expect(body).toEqual({phone:'+8801812345678',consent:true,amount:'5.00'});payment={status:'otp_sent',payer:body.phone,otp_attempts:0};return req()[0]}
  if(path.endsWith('/payment/verify')){expect(body.otp).toBe('123456');payment={...payment,status:'paid',code:'S1000'};return req()[0]}
  throw Error('Unexpected '+path);
 });
 render(<TailoringRequests design={design} token="fixture-session" api={api}/>);
 await screen.findByText('Approved summary only');
 fireEvent.click(screen.getByLabelText(/I approve this exact SMS/));
 const send=screen.getByRole('button',{name:'Send approved Applink SMS'}) as HTMLButtonElement;
 expect(send.disabled).toBe(false);
 fireEvent.change(screen.getByLabelText('Your mobile number'),{target:{value:'+8801812345678'}});
 fireEvent.click(screen.getByLabelText(/I approve a charge of BDT 5.00/));
 fireEvent.click(screen.getByRole('button',{name:'Pay BDT 5.00 from mobile balance'}));
 fireEvent.change(await screen.findByLabelText(/Code sent to/),{target:{value:'12a3456'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm payment'}));
 await screen.findByText(/Payment confirmed/);
 expect((screen.getByRole('button',{name:'Send approved Applink SMS'}) as HTMLButtonElement).disabled).toBe(false);
});

test('a tailor reply appears without a manual refresh while it is awaited',async()=>{
 let polls=0;
 const api=vi.fn(async(path:string)=>{
  if(path==='/sms/status')return {can_send:true,reason:'Configured; unverified.'};
  if(path==='/tailoring-requests'){polls++;return [{id:'r1',design_id:design.id,version:1,phone:'+8801912345678',reference:'ABC',message:'m',status:'accepted',
   tailor_response:polls>2?'accepted':null,responded_via:polls>2?'ussd':undefined,created:new Date().toISOString()}]}
  throw Error('Unexpected '+path);
 });
 render(<TailoringRequests design={design} token="fixture-session" api={api} pollMs={20}/>);
 await screen.findByText(/Waiting for the tailor's reply/);
 await screen.findByText('Tailor response: accepted via USSD',{},{timeout:2000});
});
