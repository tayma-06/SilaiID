import {expect,test} from 'vitest';
import {render} from '@testing-library/react';
import Garment from '../app/components/Garment';

test('a dress preview uses the dress silhouette and renders its accent color',()=>{
 const {getByRole,container}=render(<Garment design={{garment:'Dress',neckline:'V-neck',color:'#d9792b',accent_color:'#6b1f2a',sleeves:'Three-quarter',silhouette:'Flared',sleeve_style:'Straight',pattern:'Floral',decoration:['print']}}/>);
 expect(getByRole('img').getAttribute('aria-label')).toContain('Dress');
 expect(container.querySelector('path[fill="#6b1f2a"]')).toBeTruthy();
});
