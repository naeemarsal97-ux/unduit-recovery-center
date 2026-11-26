import type { RawRow } from '../domain/types';

/**
 * Assessment seed data, verbatim. All data is fictional.
 * Kept immutable and separate from mutable application state.
 */
export const SEED_CSV = `ID,Name,Personal email,Country,Last day,Device,Serial,Status,Ship-from address,Notes
E1001,Sara Malik,sara.m@gmail.com,United States,2026-11-28,MacBook Pro 14,C02FK1A1,Assigned,"221 Elm St, Austin TX 78701",
E1002,James Ortiz,jortiz@outlook.com,United States,2026-11-20,Dell Latitude 7440,DL7440-88A1,Assigned,"9 Pine Ave, Denver CO 80203",Kit delivered 2026-11-22; not shipped back yet
E1003,Priya Nair,priya.nair@gmail.com,United Kingdom,2026-11-25,MacBook Air 13,C02GH7B2,Assigned,"14 Mill Lane, Leeds LS1 4AB",
E1004,Tom Becker,tom.becker@gmail.com,Germany,2026-11-15,Lenovo ThinkPad T14,PF3XK2,Assigned,"Hauptstr. 5, 10115 Berlin",
E1004,Tom Becker,Tom.Becker@Gmail.com,Germany,2026-11-15,Lenovo ThinkPad T14,PF3XK2,Assigned,"Hauptstr. 5, 10115 Berlin",
E1005,Ana Souza,ana.souza@gmail.com,Brazil,2026-11-27,MacBook Pro 14,C02JK9D4,Assigned,"Rua Augusta 100, Sao Paulo 01304-000",
E1006,Kevin Lee,kevin.lee@yahoo.com,United States,2026-10-16,MacBook Pro 16,C02LM3E5,Assigned,"78 Lake Rd, Chicago IL 60601",3 reminder emails sent; no reply
E1007,Fatima Khan,fatima.k@gmail.com,Pakistan,2026-11-29,Dell XPS 13,XPS13-5521,Assigned,"House 12, DHA Phase 5, Lahore",
E1008,Mark Ellis,,United States,2026-11-18,MacBook Air 13,C02NP4F6,Assigned,"301 Oak Blvd, Miami FL 33101",No personal email on file
E1009,Lina Haddad,lina.h@gmail.com,United States,2026-11-26,MacBook Pro 14,C02QR5G7,Assigned,"45 Bay St, Seattle WA 98101",
E1009,Lina Haddad,lina.h@gmail.com,United States,2026-11-26,Dell U2723 Monitor,MON-2723-11,Assigned,"45 Bay St, Seattle WA 98101",
E1010,Omar Farouk,omar.f@gmail.com,United States,2026-11-24,Lenovo ThinkPad X1,PF4ZT8,Assigned,,Address missing
E1011,Grace Kim,grace.kim@gmail.com,United States,2026-11-22,MacBook Pro 14,C02ST6H8,In repair,"12 Hill St, Boston MA 02108",At repair vendor since 2026-11-10
E1012,Daniel Roy,droy@gmail.com,Canada,2026-12-12,MacBook Air 13,C02UV7J9,Assigned,"88 King St W, Toronto ON M5H 1A1",Resignation accepted; last day not reached
E1013,Hannah Wu,hannah.wu@gmail.com,United States,2026-11-30,MacBook Pro 14,C02WX8K0,Returned,"5 Spring St, Portland OR 97201",Received at warehouse 2026-11-30; screen cracked`;

/**
 * Sample departments (fictional, added for the prototype — NOT part of the assessment seed CSV).
 * Kept separate so the original seed stays verbatim.
 */
export const SAMPLE_DEPARTMENTS: Record<string, string> = {
  E1001: 'Engineering',
  E1002: 'Sales',
  E1003: 'Product',
  E1004: 'Engineering',
  E1005: 'Customer Success',
  E1006: 'Sales',
  E1007: 'Finance',
  E1008: 'Marketing',
  E1009: 'Design',
  E1010: 'Engineering',
  E1011: 'Operations',
  E1012: 'Product',
  E1013: 'People',
};

/** Minimal RFC-4180-style CSV parser (handles quoted fields with commas). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') {
        cells.push(cur);
        cur = '';
      } else cur += ch;
    }
    cells.push(cur);
    rows.push(cells);
  }
  return rows;
}

export function parseSeed(csv: string = SEED_CSV): RawRow[] {
  const [, ...body] = parseCsv(csv);
  return body.map(([id, name, email, country, lastDay, device, serial, status, address, notes]) => ({
    id: id ?? '',
    name: name ?? '',
    email: email ?? '',
    country: country ?? '',
    lastDay: lastDay ?? '',
    device: device ?? '',
    serial: serial ?? '',
    status: status ?? '',
    address: address ?? '',
    notes: notes ?? '',
  }));
}
