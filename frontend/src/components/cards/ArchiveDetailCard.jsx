import { UserRound } from "lucide-react";
import AttachmentCard from "./AttachmentCard";

const formatDate = (value) => {
    if (!value) return "-";

    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split("-");
        return `${day}/${month}/${year}`;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(date);
};

const formatRupiah = (value) => {
    if (value === null || value === undefined || value === "") return "-";

    const digits = String(value).replace(/\D/g, "");
    if (!digits) return "-";

    return `Rp${new Intl.NumberFormat("id-ID").format(Number(digits))}`;
};

const displayValue = (value) => {
    if (value === null || value === undefined || value === "") return "-";
    return value;
};

const ArchiveDetailCard = ({ archive = {}, onDownload, className = "" }) => {
    const attachmentSource =
        Array.isArray(archive.attachments) && archive.attachments.length > 0
            ? archive.attachments
            : archive.attachment ?? archive.file;
    const attachments = Array.isArray(attachmentSource)
        ? attachmentSource
        : attachmentSource
          ? [attachmentSource]
          : [];
    const uploaderTeam =
        archive.uploader?.team ||
        archive.uploaderTeam ||
        archive.team ||
        "Tim belum tersedia";

    const fields = [
        {
            label: "Nama Pekerjaan",
            value: displayValue(archive.jobName || archive.title),
        },
        {
            label: "Jenis Dokumen",
            value: displayValue(archive.documentType),
        },
        ...(archive.documentNumber
            ? [{ label: "Nomor Dokumen", value: archive.documentNumber }]
            : []),
        {
            label: "Pelaksanaan Pekerjaan",
            value: displayValue(archive.workExecution),
        },
        {
            label: "Unit Pekerjaan",
            value: displayValue(archive.workUnit),
        },
        {
            label: "Tanggal Kontrak",
            value: formatDate(archive.contractDate || archive.ContractDate),
        },
        {
            label: "Tanggal Pekerjaan",
            value: formatDate(archive.workDate),
        },
        {
            label: "Nilai Pekerjaan Sebelum PPN",
            value: formatRupiah(archive.valueBeforePpn),
        },
        {
            label: "Nilai Pekerjaan Setelah PPN",
            value: formatRupiah(archive.valueAfterPpn),
        },
    ];

    return (
        <article
            className={`mx-auto w-full max-w-5xl rounded-2xl bg-white px-6 py-8 shadow-xl sm:px-10 sm:py-12 ${className}`.trim()}
        >
            <h1 className="mb-3 text-center text-2xl font-semibold text-black sm:text-3xl">
                Dokumen Arsip
            </h1>

            <dl className="mx-auto w-full max-w-md space-y-4">
                {fields.map(({ label, value }) => (
                    <div key={label}>
                        <dt className="text-base font-semibold text-emerald">
                            {label}
                        </dt>
                        <dd className="mt-1 break-words text-base text-black sm:text-lg">
                            {value}
                        </dd>
                    </div>
                ))}
            </dl>

            <hr className="my-8 border-t border-emerald/50" />

            <section aria-labelledby="archive-attachments-heading">
                <h2
                    id="archive-attachments-heading"
                    className="mb-3 text-center text-xl font-semibold text-emerald sm:text-2xl"
                >
                    Lampiran
                </h2>

                {attachments.length > 0 ? (
                    <div className="space-y-6">
                        {attachments.map((attachment, index) => (
                            <AttachmentCard
                                key={attachment?.id ?? `${index}-${attachment?.name ?? "file"}`}
                                attachment={attachment}
                                onDownload={onDownload}
                            />
                        ))}
                    </div>
                ) : (
                    <p className="py-8 text-center text-base text-dark-grey-green">
                        Belum ada dokumen terlampir.
                    </p>
                )}
            </section>

            <div className="mt-8 flex justify-end">
                <div className="flex items-center gap-2 text-base text-black">
                    <UserRound size={20} className="text-emerald" aria-hidden="true" />
                    <span>{uploaderTeam}</span>
                </div>
            </div>
        </article>
    );
};

export default ArchiveDetailCard;
