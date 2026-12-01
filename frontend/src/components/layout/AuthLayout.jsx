//untuk desain gambar di section kiri
import workersImage from "../../assets/workers.png";

const AuthLayout = ({ children }) => {
    return (
        <main className="min-h-screen bg-white lg:grid lg:grid-cols-[45.35%_54.65%]">
            <aside className="relative min-h-[21rem] overflow-hidden bg-baby-green px-8 pt-10 sm:px-12 lg:min-h-screen lg:px-16 lg:pt-28">
                <div className="relative z-10">
                    <h1 className="text-4xl font-bold leading-tight text-emerald sm:text-5xl xl:text-5xl">
                        WCTR Archive
                    </h1>
                    <div className="mt-2 h-2 w-48 bg-kuning-jeruk sm:w-56" />
                </div>

                <img
                    src={workersImage}
                    alt="Ilustrasi pekerja mengelola arsip"
                    className="absolute bottom-0 left-1/2 max-h-52 w-[min(94%,620px)] -translate-x-1/2 object-contain lg:max-h-[55vh]"
                />
            </aside>

            <section className="flex min-h-[60vh] items-center justify-center px-5 py-10 sm:px-10 lg:min-h-screen lg:px-12">
                <div className="w-full max-w-[42rem]">{children}</div>
            </section>
        </main>
    );
};

export default AuthLayout;