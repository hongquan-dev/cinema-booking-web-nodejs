const Breadcrumbs = ({ paths, icon: Icon }) => {
    return (
        <nav className="flex items-center text-[13px] text-gray-500 font-medium py-3 overflow-hidden">
            {paths.map((path, index) => {
                const isLast = index === paths.length - 1;
                const isFirst = index === 0;

                return (
                    <div key={index} className="flex items-center min-w-0">
                        {!isFirst && <span className="text-gray-300 mx-2 flex-none">/</span>}

                        <div className="flex items-center gap-1.5 min-w-0">
                            {isFirst && Icon && <Icon size={14} className="text-gray-400 opacity-80 hidden sm:block" />}

                            {isLast ? (
                                <span className="text-gray-800 font-bold truncate">
                                    {path}
                                </span>
                            ) : (
                                <>
                                    <span className="hidden sm:inline opacity-80 text-gray-600 whitespace-nowrap">
                                        {path}
                                    </span>
                                    <span className="inline sm:hidden text-gray-400">
                                        ...
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                );
            })}
        </nav>
    );
};

export default Breadcrumbs;