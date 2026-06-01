import React from 'react';
import { Hero } from '../components/Hero';

/**
 * Hero 组件使用示例
 * 展示在不同场景下的调用方式
 */
const HeroDemo: React.FC = () => {
  const handleGetStarted = () => {
    console.log('点击「开始使用」');
  };

  const handleLearnMore = () => {
    console.log('点击「了解更多」');
  };

  return (
    <div>
      {/* 示例 1：默认用法 */}
      <Hero
        title="构建下一代智能协作系统"
        subtitle="Forge 是一个多智能体协作开发平台，让 AI Agent 团队协同工作，从需求到代码一气呵成。"
        primaryCta="开始使用"
        secondaryCta="了解更多"
        onPrimaryClick={handleGetStarted}
        onSecondaryClick={handleLearnMore}
      />
    </div>
  );
};

export default HeroDemo;
