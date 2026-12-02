declare module "convert-units" {
  interface UnitConverter {
    from(unit: string): UnitConverter;
    to(unit: string): number;
  }
  function convert(value: number): UnitConverter;
  export default convert;
}

declare module "periodic-table-data-complete" {
  export const pTable: string;
  export const pTableUnits: unknown;
  export const pTableProperties: unknown;
}
