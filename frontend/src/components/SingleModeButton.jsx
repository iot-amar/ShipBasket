import React from "react";
import { Sun, Moon, RotateCw } from "lucide-react";

const PrideFlagIcon = ({ size = 16, className }) => (
    <svg 
        xmlns="http://www.w3.org/2000/svg" 
        viewBox="0 0 24 24" 
        width={size} 
        height={size} 
        className={className}
        style={{ display: 'inline-block', verticalAlign: 'middle', borderRadius: '3px', overflow: 'hidden' }}
    >
        <rect x="2" y="3" width="20" height="3" fill="#ef4444" rx="1" />
        <rect x="2" y="6" width="20" height="3" fill="#f97316" />
        <rect x="2" y="9" width="20" height="3" fill="#eab308" />
        <rect x="2" y="12" width="20" height="3" fill="#22c55e" />
        <rect x="2" y="15" width="20" height="3" fill="#3b82f6" />
        <rect x="2" y="18" width="20" height="3" fill="#a855f7" rx="1" />
    </svg>
);

export default function SingleModeButton({ theme, setTheme, id = "single-mode-toggle-btn", fullWidth = false }) {
    const handleToggle = () => {
        setTheme((prev) => {
            if (prev === "dark") return "light";
            if (prev === "light") return "pride";
            return "dark";
        });
    };

    const getThemeMeta = () => {
        switch (theme) {
            case "light":
                return {
                    label: "Light Mode",
                    next: "Pride Mode",
                    icon: <Sun size={16} style={{ color: "#f59e0b" }} />,
                };
            case "pride":
                return {
                    label: "Pride Mode 🏳️‍🌈",
                    next: "Dark Mode",
                    icon: <PrideFlagIcon size={16} />,
                };
            case "dark":
            default:
                return {
                    label: "Dark Mode",
                    next: "Light Mode",
                    icon: <Moon size={16} style={{ color: "#38bdf8" }} />,
                };
        }
    };

    const meta = getThemeMeta();

    return (
        <button
            id={id}
            type="button"
            className={`single-mode-toggle-btn ${theme}-active-mode ${fullWidth ? "full-width" : ""}`}
            onClick={handleToggle}
            title={`Current: ${meta.label}. Click to switch to ${meta.next}`}
            aria-label={`Switch Theme Mode (Current: ${meta.label})`}
        >
            <div className="single-mode-icon-wrapper">
                {meta.icon}
            </div>
            <span className="single-mode-label">{meta.label}</span>
            <div className="single-mode-switch-hint">
                <RotateCw size={12} className="single-mode-spin-icon" />
            </div>
        </button>
    );
}
