import {expect,test} from 'vitest';
import {changeMeasurementUnit,measurementWarnings} from '../app/components/measurementUnits';

test('switching units preserves physical dimensions, blanks and requires reapproval',()=>{
 const profile={unit:'cm',bust:90,waist:75,hip:100,shoulder:38,sleeve:50,length:'',approved:true};
 const inches=changeMeasurementUnit(profile,'in');
 expect(inches.bust).toBeCloseTo(90/2.54,10);expect(inches.length).toBe('');expect(inches.approved).toBe(false);
 const cm=changeMeasurementUnit(inches,'cm');
 expect(cm.bust).toBeCloseTo(90,10);expect(cm.shoulder).toBeCloseTo(38,10);
 expect(profile.approved).toBe(true);expect(profile.unit).toBe('cm');
});

test('shoulder warning asks to check definition/unit without judging body proportions',()=>{
 expect(measurementWarnings({unit:'in',shoulder:44})[0]).toMatch(/width and unit/);
 expect(measurementWarnings({unit:'cm',shoulder:44})).toEqual([]);
});
