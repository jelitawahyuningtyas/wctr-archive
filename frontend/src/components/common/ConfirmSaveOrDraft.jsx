import { useEffect, useId, useRef } from "react";
import { FilePlus2, Files, X } from "lucide-react";
import Button from "../ui/Button";

const ConfirmSaveOrDraft = ({
    isOpen = false,
    onCancel,
    onSaveAsDraft,
    onSaveAsArchive,
    isSaving = false,
}) => {
    const titleId = useId();
    const descriptionId = useId();
    const onCancelRef = useRef(onCancel);

    useEffect(() => {
        onCancelRef.current = onCancel;
    }, [onCancel]);

    useEffect(() => {
        if (!isOpen) return undefined;

        const previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDown = (event) => {
            if (event.key === "Escape") onCancelRef.current?.();
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.body.style.overflow = previousBodyOverflow;
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={(event) => {
                if (event.target === event.currentTarget) onCancel?.();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                className="relative w-full max-w-2xl rounded-lg bg-white px-6 py-8 shadow-2xl sm:px-10 sm:py-9"
            >
                <button
                    type="button"
                    aria-label="Tutup pilihan penyimpanan"
                    onClick={onCancel}
                    className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full text-black/70 transition-colors hover:bg-baby-grey focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald"
                >
                    <X size={20} aria-hidden="true" />
                </button>

                <div className="text-center">
                    <h2
                        id={titleId}
                        className="text-xl font-semibold text-black sm:text-2xl"
                    >
                        Simpan dokumen sebagai apa?
                    </h2>
                    <p
                        id={descriptionId}
                        className="mx-auto mt-3 max-w-xl text-sm text-black/65 sm:text-base"
                    >
                        Pilih apakah dokumen akan langsung disimpan sebagai arsip
                        atau disimpan sebagai draft untuk dilanjutkan nanti.
                    </p>

                    <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
                        <Button
                            type="button"
                            variant="secondarywhite"
                            className="min-h-10 rounded-full px-5 font-medium"
                            onClick={onCancel}
                            disabled={isSaving}
                        >
                            Batal
                        </Button>

                        <Button
                            type="button"
                            variant="secondary"
                            className="min-h-10 rounded-full px-5 font-medium"
                            onClick={onSaveAsDraft}
                            disabled={isSaving}
                        >
                            <FilePlus2 size={18} aria-hidden="true" />
                            Simpan sebagai Draft
                        </Button>

                        <Button
                            type="button"
                            variant="primary"
                            className="min-h-10 rounded-full px-5 font-medium"
                            onClick={onSaveAsArchive}
                            disabled={isSaving}
                        >
                            <Files size={18} aria-hidden="true" />
                            Simpan sebagai Arsip
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ConfirmSaveOrDraft;
