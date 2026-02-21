#!/usr/bin/env python3
"""Convierte un Excel de censo a voters.json.

Soporta columnas:
- Identificación (obligatoria)
- Estudiante (obligatoria)
- Curso (opcional)

Uso:
  python tools/excel_to_voters.py --in "censo.xlsx" --out "voters.json" --curso-default "6A"
"""

import argparse
import json
import pandas as pd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True, help="Ruta del archivo Excel")
    ap.add_argument("--out", dest="out", required=True, help="Ruta del voters.json de salida")
    ap.add_argument("--sheet", default=None, help="Nombre de hoja (opcional)")
    ap.add_argument("--curso-default", default="", help="Curso por defecto si la columna Curso no existe")
    args = ap.parse_args()

    df = pd.read_excel(args.inp, sheet_name=args.sheet)

    # Normaliza nombres de columnas (por si vienen con espacios)
    df.columns = [str(c).strip() for c in df.columns]

    if 'Identificación' not in df.columns or 'Estudiante' not in df.columns:
        raise SystemExit("El Excel debe tener columnas: 'Identificación' y 'Estudiante'.")

    has_curso = 'Curso' in df.columns

    voters = {}
    for _, row in df.iterrows():
        codigo = str(row['Identificación']).strip()
        nombre = str(row['Estudiante']).strip()
        if not codigo or codigo.lower() == 'nan':
            continue
        curso = str(row['Curso']).strip() if has_curso else args.curso_default
        if curso.lower() == 'nan':
            curso = args.curso_default
        voters[codigo] = {"nombre": nombre, "curso": curso}

    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(voters, f, ensure_ascii=False, indent=2)

    print(f"OK: {len(voters)} votantes -> {args.out}")


if __name__ == '__main__':
    main()
