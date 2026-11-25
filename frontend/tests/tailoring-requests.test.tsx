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
