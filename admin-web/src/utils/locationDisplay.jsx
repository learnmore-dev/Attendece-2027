export function googleMapsUrl(lat, lng) {
  if (lat == null || lng == null) return null;
  const la = Number(lat);
  const ln = Number(lng);
  if (Number.isNaN(la) || Number.isNaN(ln)) return null;
  return `https://www.google.com/maps?q=${la},${ln}`;
}

/**
 * Row: address text + optional map link (check-in / check-out).
 */
export function AttendanceLocationCell({ row }) {
  const inAddr = row.check_in_address?.trim();
  const outAddr = row.check_out_address?.trim();
  const inUrl = googleMapsUrl(row.check_in_latitude, row.check_in_longitude);
  const outUrl = googleMapsUrl(row.check_out_latitude, row.check_out_longitude);

  if (!inAddr && !outAddr && !inUrl && !outUrl) {
    if (row.location_display) return <span className="muted">{row.location_display}</span>;
    return <span className="muted">No GPS</span>;
  }

  const line = (prefix, addr, url, acc) => (
    <div key={prefix} className="loc-line">
      <span className="loc-prefix">{prefix}</span>
      <span className="loc-addr">{addr || 'Coordinates'}</span>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="loc-link">
          Map
        </a>
      ) : null}
      {acc != null ? <span className="muted"> ±{Math.round(acc)}m</span> : null}
    </div>
  );

  return (
    <div className="loc-stack">
      {(inAddr || inUrl) &&
        line(
          'In',
          inAddr ||
            (row.check_in_latitude != null
              ? `${Number(row.check_in_latitude).toFixed(6)}, ${Number(row.check_in_longitude).toFixed(6)}`
              : ''),
          inUrl,
          row.check_in_accuracy_m
        )}
      {(outAddr || outUrl) &&
        line(
          'Out',
          outAddr ||
            (row.check_out_latitude != null
              ? `${Number(row.check_out_latitude).toFixed(6)}, ${Number(row.check_out_longitude).toFixed(6)}`
              : ''),
          outUrl,
          row.check_out_accuracy_m
        )}
    </div>
  );
}

export function formatDashboardLocation(row) {
  const addr = row.check_in_address?.trim();
  if (addr) return addr;
  if (row.check_in_latitude != null && row.check_in_longitude != null) {
    const acc = row.check_in_accuracy_m != null ? ` ±${Math.round(row.check_in_accuracy_m)}m` : '';
    return `${Number(row.check_in_latitude).toFixed(6)}, ${Number(row.check_in_longitude).toFixed(6)}${acc}`;
  }
  return '—';
}