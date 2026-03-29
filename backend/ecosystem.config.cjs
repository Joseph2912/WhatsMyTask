module.exports = {
    apps: [
        {
            name:          "sandbox-backend",
            script:        "dist/index.js",
            cwd:           __dirname,
            env_file:      ".env",
            watch:         false,
            autorestart:   true,
            max_restarts:  10,
            restart_delay: 3000,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
        },
    ],
};
