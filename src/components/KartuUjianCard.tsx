import { ShieldCheck } from 'lucide-react';
import { KartuUjianSettings, PaperSize, StudentCardRecord } from '../lib/kartuUjian';

interface KartuUjianCardProps {
  student: StudentCardRecord;
  kelasNama: string;
  config: KartuUjianSettings;
  paperSize?: PaperSize;
  isPreview?: boolean;
}

export function KartuUjianCard({
  student,
  kelasNama,
  config,
  paperSize,
  isPreview = false,
}: KartuUjianCardProps) {
  const effectivePaper = paperSize || config.ukuranKertas;
  const isF4 = effectivePaper === 'F4';

  return (
    <article
      className={`kartu-ujian-card bg-white border border-slate-800 rounded-md flex flex-col justify-between overflow-hidden text-slate-900 select-none box-border ${
        isPreview ? 'w-full max-w-[380px] min-h-[218px] shadow-md' : 'w-full h-full'
      }`}
      style={
        isPreview
          ? undefined
          : {
              padding: isF4 ? '2.4mm 2.8mm' : '1.9mm 2.5mm',
              fontSize: isF4 ? '8.5pt' : '7.8pt',
              lineHeight: 1.22,
            }
      }
    >
      {/* Header / Kop Kartu */}
      <div
        className={`flex items-center gap-2 border-b-[1.5px] border-double border-slate-800 ${
          isPreview ? 'px-3 pt-2.5 pb-2' : 'pb-[1.2mm]'
        }`}
      >
        <div
          className={`shrink-0 flex items-center justify-center rounded border border-slate-200 bg-slate-50 overflow-hidden ${
            isPreview ? 'w-10 h-10 p-1' : isF4 ? 'w-[10mm] h-[10mm] p-[0.5mm]' : 'w-[8.8mm] h-[8.8mm] p-[0.5mm]'
          }`}
        >
          {config.logoKop ? (
            <img
              src={config.logoKop}
              alt="Logo Kop"
              className="w-full h-full object-contain"
            />
          ) : (
            <ShieldCheck className={isPreview ? 'w-6 h-6 text-violet-600' : 'w-5 h-5 text-slate-700'} />
          )}
        </div>

        <div className="flex-1 min-w-0 text-center">
          <div
            className={`font-extrabold uppercase tracking-wide text-slate-900 truncate ${
              isPreview ? 'text-[11px]' : isF4 ? 'text-[8.2pt]' : 'text-[7.5pt]'
            }`}
          >
            {config.headerKartu || 'KARTU PESERTA UJIAN'}
          </div>
          <div
            className={`font-bold uppercase text-slate-800 truncate ${
              isPreview ? 'text-[10px]' : isF4 ? 'text-[7.6pt]' : 'text-[7pt]'
            }`}
          >
            {config.namaSekolah || 'NAMA SEKOLAH'}
          </div>
          <div
            className={`font-semibold text-violet-800 leading-tight ${
              isPreview ? 'text-[9.5px]' : isF4 ? 'text-[6.8pt]' : 'text-[6.2pt]'
            }`}
          >
            {config.namaUjian || 'UJIAN BERBASIS KOMPUTER'}
          </div>
          {(config.jenisUjian || config.kopKartu) && (
            <div
              className={`text-slate-600 leading-tight ${
                isPreview ? 'text-[8.5px]' : isF4 ? 'text-[6.1pt]' : 'text-[5.6pt]'
              }`}
            >
              {[config.jenisUjian, config.kopKartu].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      </div>

      {/* Body: Student Info + Headmaster Signature */}
      <div
        className={`flex-1 flex items-stretch justify-between gap-1.5 min-h-0 ${
          isPreview ? 'px-3 py-2.5' : 'pt-[1.2mm]'
        }`}
      >
        {/* Student Data */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="font-semibold text-slate-600 pr-1 py-[0.3mm] whitespace-nowrap align-top w-[13.5mm]">
                  Nama
                </td>
                <td className="pr-1 py-[0.3mm] align-top">:</td>
                <td className="font-bold text-slate-900 py-[0.3mm] align-top leading-tight break-words">
                  {student.nama || '-'}
                </td>
              </tr>
              <tr>
                <td className="font-semibold text-slate-600 pr-1 py-[0.3mm] whitespace-nowrap align-top">
                  Kelas
                </td>
                <td className="pr-1 py-[0.3mm] align-top">:</td>
                <td className="font-semibold text-slate-800 py-[0.3mm] align-top leading-tight break-words">
                  {kelasNama || '-'}
                </td>
              </tr>
              <tr>
                <td className="font-semibold text-slate-600 pr-1 py-[0.3mm] whitespace-nowrap align-top">
                  Username
                </td>
                <td className="pr-1 py-[0.3mm] align-top">:</td>
                <td className="font-mono font-bold text-slate-900 py-[0.3mm] align-top leading-tight break-all">
                  {student.username || '-'}
                </td>
              </tr>
              <tr>
                <td className="font-semibold text-slate-600 pr-1 py-[0.3mm] whitespace-nowrap align-top">
                  Password
                </td>
                <td className="pr-1 py-[0.3mm] align-top">:</td>
                <td className="font-mono font-bold text-slate-900 py-[0.3mm] align-top leading-tight break-all">
                  {student.password || '-'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* TTD Kepala Sekolah */}
        <div
          className={`shrink-0 flex flex-col justify-end items-center text-center border-l border-dashed border-slate-200 pl-1.5 ${
            isPreview ? 'w-[132px]' : isF4 ? 'w-[34mm]' : 'w-[32mm]'
          }`}
        >
          {config.kotaTanggal && (
            <div className={isPreview ? 'text-[8.5px] text-slate-600 leading-tight break-words' : 'text-[5.5pt] text-slate-600 leading-tight break-words'}>
              {config.kotaTanggal}
            </div>
          )}
          <div className={isPreview ? 'text-[9px] font-semibold text-slate-700 leading-tight' : 'text-[6pt] font-semibold text-slate-700 leading-tight'}>
            {config.jabatanPenandatangan || 'Kepala Sekolah'}
          </div>

          <div
            className={`w-full flex items-center justify-center my-[0.4mm] ${
              isPreview ? 'h-10' : isF4 ? 'h-[11mm]' : 'h-[8.5mm]'
            }`}
          >
            {config.ttdKepalaSekolah ? (
              <img
                src={config.ttdKepalaSekolah}
                alt="TTD Kepala Sekolah"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-[6pt] text-slate-300 italic">(TTD)</span>
            )}
          </div>

          <div
            className={`font-bold text-slate-900 underline decoration-slate-500 underline-offset-2 leading-tight break-words ${
              isPreview ? 'text-[9px]' : isF4 ? 'text-[6.2pt]' : 'text-[5.7pt]'
            }`}
          >
            {config.namaKepalaSekolah || '........................'}
          </div>
          {config.nipKepalaSekolah && (
            <div className={isPreview ? 'text-[8px] text-slate-500 leading-tight mt-0.5 break-words' : 'text-[5.2pt] text-slate-500 leading-tight break-words'}>
              NIP. {config.nipKepalaSekolah}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
