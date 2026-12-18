import {afterEach,expect,test,vi} from 'vitest';
import {downloadBlob} from '../app/lib/download';

const originalCreate=URL.createObjectURL;
const originalRevoke=URL.revokeObjectURL;

afterEach(()=>{
 vi.useRealTimers();
 vi.restoreAllMocks();
 URL.createObjectURL=originalCreate;
 URL.revokeObjectURL=originalRevoke;
});

test('downloadBlob appends the link before clicking and revokes the URL later',()=>{
 vi.useFakeTimers();
 const click=vi.fn();
 const remove=vi.fn();
 const anchor={href:'',download:'',rel:'',style:{display:''},click,remove};
 vi.spyOn(document,'createElement').mockReturnValue(anchor as unknown as HTMLAnchorElement);
 const append=vi.spyOn(document.body,'appendChild').mockImplementation(node=>node);
 const create=vi.fn(()=> 'blob:test');
 const revoke=vi.fn();
 URL.createObjectURL=create as typeof URL.createObjectURL;
 URL.revokeObjectURL=revoke as typeof URL.revokeObjectURL;

 downloadBlob(new Blob(['test']),'tailoring.pdf');

 expect(create).toHaveBeenCalledTimes(1);
 expect(append).toHaveBeenCalledWith(anchor);
 expect(click).toHaveBeenCalledTimes(1);
 expect(remove).toHaveBeenCalledTimes(1);
 expect(anchor.download).toBe('tailoring.pdf');
 expect(revoke).not.toHaveBeenCalled();
 vi.advanceTimersByTime(30000);
 expect(revoke).toHaveBeenCalledWith('blob:test');
});
