import { estimateDressSize, sizeChartSource } from '../lib/autoSize';

export default function AutoSize({ profile }: { profile?: Record<string, any> }) {
  const size = estimateDressSize(profile);
  return <div className="auto-size" aria-label="Automatic size estimate" role="status">
    <div><span>YOUR SIZE · AUTOMATIC</span><strong>{size ? size.label === 'Custom fit' ? size.label : `Approx. ${size.label}` : 'Add your measurements'}</strong></div>
    <p>{!size ? 'Detected or entered bust, waist and hip measurements calculate your size automatically.' : size.outside ? 'Your measurements fall outside this reference chart. The mannequin still uses your actual measurements.' : `${size.estimated ? 'Based on photo estimates. ' : ''}${size.mixed ? 'Your proportions span sizes; the largest required size is shown. ' : ''}The mannequin uses your actual measurements.`}</p>
    {size && <small><a href={sizeChartSource} target="_blank" rel="noreferrer">Libas dress chart reference</a> · Labels vary by brand and style. Confirm before ordering.</small>}
  </div>;
}
