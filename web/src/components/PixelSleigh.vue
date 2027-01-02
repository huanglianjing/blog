<template>
  <g class="sleigh">
    <!-- 礼物 -->
    <g transform="translate(2 7)">
      <path fill="var(--sleigh-red)" d="M0 2h6v5H0z" />
      <path fill="var(--sleigh-shadow)" d="M0 3h6v1H0z" />
      <path fill="var(--sleigh-gold)" d="M1 0h1v1H1zM4 0h1v1H4zM2 1h2v6H2z" />
    </g>
    <!-- 圣诞老人，帽沿和胡子用细描边与浅色背景分开 -->
    <g transform="translate(7 0)">
      <path fill="var(--trim)" stroke="var(--trim)" d="M2 2h1v1H2zM1 3h3v1H1zM2 4h1v1H2zM5 4h7v1H5zM5 5h3v2H5zM6 7h6v1H6zM7 8h4v1H7z" />
      <path fill="var(--sleigh-red)" d="M6 0h3v1h1v1h1v2H6V3H3V2h1V1h2zM5 8h4v1h1v2H5zM4 12h7v1H4zM12 6h1v1h-1z" />
      <path fill="var(--sleigh-shadow)" d="M4 9h1v2H4z" />
      <path fill="var(--sleigh-gold)" d="M7 5h5v2H7zM7 11h1v1H7z" />
      <path fill="var(--snow)" d="M2 2h1v1h1v1H3v1H2V4H1V3h1zM5 4h7v1H8v1H7v1h5v1h-1v1H7V8H6V7H5zM10 9h2v1h-1v1h-1z" />
      <path fill="var(--ink)" d="M10 5h1v1h-1zM11 10h2v1h-2zM4 11h3v1H4zM8 11h2v1H8z" />
    </g>
    <!-- 驯鹿 -->
    <g transform="translate(30 1)">
      <path fill="var(--wood)" d="M7 0h1v1h1V0h1v2h1V1h1v1h-2v2h1v1h1v2H9v1H7V4H6V3h1v1h2V2H7zM0 8h1v1h6v2H1V9H0zM2 11h2v1H2zM1 12h1v1H1zM0 13h1v1H0zM4 12h1v1H4zM5 11h4v1H5zM7 12h1v1H7zM9 12h1v1H9z" />
      <path fill="var(--snow)" d="M9 7h2v1H9z" />
      <path fill="var(--ink)" d="M9 5h1v1H9zM0 14h1v1H0zM4 13h1v1H4zM8 13h1v1H8zM10 13h1v1h-1z" />
      <path fill="var(--sleigh-red)" d="M12 6h1v1h-1zM6 8h3v1H6z" />
      <path fill="var(--sleigh-gold)" d="M7 9h1v1H7z" />
    </g>
    <!-- 雪橇、滑板和缰绳 -->
    <path fill="var(--sleigh-shadow)" d="M0 11h3v2h14v-2h4v2h-2v3H4v-2H2v-2H0Z" />
    <path fill="var(--sleigh-gold)" d="M3 13h15v1H3Zm2 3h1v2h9v-2h1v2h4v-1h1v-1h1v2h-1v1H2v-1h3Z" />
    <path fill="var(--wood)" d="M18 10h3v1h-3Zm3 1h3v1h-3Zm3 1h6v1h-6Zm6-1h3v1h-3Zm3-1h3v1h-3Z" />
  </g>
</template>

<style scoped>
.sleigh {
  --sleigh-red: #c73734;
  --sleigh-shadow: #90262a;
  --sleigh-gold: #d19429;
  --wood: #895747;
  --trim: #acbac3;
  --snow: #fff;
  --ink: #211b19;
}

:root[data-theme='dark'] .sleigh {
  --sleigh-red: #fa6561;
  --sleigh-shadow: #c6363e;
  --sleigh-gold: #ffd374;
  --wood: #b97557;
  --trim: #486075;
  --snow: #e4effa;
  --ink: #f0f3f6;
}
</style>
