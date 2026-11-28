import { Pipe, PipeTransform } from '@angular/core';

const INDIAN_NUMBER_FORMATTER = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

@Pipe({
  name: 'indianNumber',
  standalone: true,
})
export class IndianNumberPipe implements PipeTransform {
  transform(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '0.00';
    }

    const numeric = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
    if (!Number.isFinite(numeric)) {
      return String(value);
    }

    return INDIAN_NUMBER_FORMATTER.format(numeric);
  }
}

