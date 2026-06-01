import React from 'react';
import './Hero.css';

export interface HeroProps {
  /** 主标题 */
  title: string;
  /** 副标题/描述文字 */
  subtitle: string;
  /** 主按钮文字 */
  primaryCta?: string;
  /** 次按钮文字 */
  secondaryCta?: string;
  /** 主按钮点击回调 */
  onPrimaryClick?: () => void;
  /** 次按钮点击回调 */
  onSecondaryClick?: () => void;
  /** 背景图片 URL（可选） */
  backgroundImage?: string;
  /** 额外类名 */
  className?: string;
}

/**
 * Hero 组件 — 首页大横幅
 *
 * 功能: 展示标题、副标题和行动号召按钮
 * 特性: 响应式布局、渐变背景、淡入动画
 */
export const Hero: React.FC<HeroProps> = ({
  title,
  subtitle,
  primaryCta = '开始使用',
  secondaryCta = '了解更多',
  onPrimaryClick,
  onSecondaryClick,
  backgroundImage,
  className = '',
}) => {
  const style: React.CSSProperties = backgroundImage
    ? {
        backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.85), rgba(30, 41, 59, 0.75)), url(${backgroundImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {};

  return (
    <section
      className={`hero ${className}`}
      style={style}
    >
      {/* 装饰性背景渐变（无背景图时显示） */}
      {!backgroundImage && <div className="hero__gradient-bg" />}

      <div className="hero__container">
        {/* 徽标/标签 */}
        <div className="hero__badge">
          <span className="hero__badge-dot" />
          Forge Engine v2.1
        </div>

        {/* 主标题 */}
        <h1 className="hero__title">{title}</h1>

        {/* 副标题 */}
        <p className="hero__subtitle">{subtitle}</p>

        {/* 按钮组 */}
        <div className="hero__actions">
          <button
            className="hero__btn hero__btn--primary"
            onClick={onPrimaryClick}
            type="button"
          >
            {primaryCta}
            <svg
              className="hero__btn-icon"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="M12 5l7 7-7 7" />
            </svg>
          </button>
          <button
            className="hero__btn hero__btn--secondary"
            onClick={onSecondaryClick}
            type="button"
          >
            {secondaryCta}
          </button>
        </div>
      </div>

      {/* 底部波浪装饰 */}
      <div className="hero__wave" aria-hidden="true">
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none">
          <path
            fill="rgba(255,255,255,0.03)"
            d="M0,40 C360,100 720,0 1080,60 C1260,80 1350,50 1440,40 L1440,100 L0,100 Z"
          />
          <path
            fill="rgba(255,255,255,0.06)"
            d="M0,60 C240,20 600,80 960,40 C1140,20 1280,50 1440,60 L1440,100 L0,100 Z"
          />
        </svg>
      </div>
    </section>
  );
};

export default Hero;
