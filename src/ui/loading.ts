import './loading.css';

export interface LoadingScreen {
  /** Fades the screen out, removes it and then resolves. */
  finish(): Promise<void>;
}

/** Drawing area of the title. The letters stand on y = 0, and the flame burns above the second "i". */
const TITLE_AREA = { x: -10, y: -540, width: 1700, height: 680 };
const TITLE_BOX = Object.values(TITLE_AREA).join(' ');
/** The middle of the flame, where the light on the letters comes from. */
const LIGHT = { x: 1126, y: -326 };
/** The flame keeps the coordinates of build/icon.svg, where it comes from. Its foot is at 512, 770. */
const FLAME_BOX = '232 110 560 700';
/** How far the light on the edges reaches into the letters. */
const EDGE = 7;
/** Half the height of a small letter. */
const LETTER_MIDDLE = -100;

/** The hand-drawn letters: roughly where each one stands, and its outline. */
const letters: readonly { readonly x: number; readonly path: string }[] = [
  { x: 231, path: 'M62 -236C43.4 -237.3 26.4 -237.9 13.8 -253.6C-12.3 -285.9 7.7 -336.2 48.9 -341.8C94.8 -347.9 114.9 -304.7 127.7 -268.6C139.7 -234.9 143.5 -198.9 150.6 -164C155.7 -139 161.2 -114.1 166.3 -89.2C169.4 -73.6 172.7 -58 174.4 -42.3C176.4 -23.6 176 -4.7 176 14C164 -0.8 151.3 -15.2 142.1 -32C133.7 -47.2 127.9 -63.8 122.2 -80.3C113.9 -104.5 106.6 -129.2 101.8 -154.4C98 -174.4 96.1 -194.7 93.7 -214.9C90.8 -240.2 86 -265.1 78.9 -289.6C75.9 -299.9 72.1 -312.1 61.2 -316.5C33.3 -327.6 11.8 -297.4 17.9 -271.9C23.7 -247.7 40.9 -242.8 62 -236ZM168.6 -15.1C179.4 -65.1 190.5 -115 204.4 -164.2C210.4 -185.5 215.9 -207.3 224.3 -227.7C227.8 -236.2 232.1 -244.3 236.5 -252.4A6 6 0 0 1 247.5 -247.6C222.8 -169.8 200.7 -91.2 177.4 -12.9A4.5 4.5 0 0 1 168.6 -15.1ZM206 -306C221.2 -289 237.6 -272.8 249.2 -253C265.8 -224.9 274.9 -192.3 283.2 -160.9C289 -138.9 293.7 -116.6 298.1 -94.2C301.5 -76.8 305.1 -59.4 306.9 -41.7C308.7 -23.2 308.7 -4.6 309 14C294.9 -5.4 280 -24.2 270.4 -46.3C262.6 -63.9 257 -82.4 251.4 -100.8C245.3 -121 239.5 -141.4 235.8 -162.2C231.2 -188.1 230.3 -214.5 225 -240.3C220.5 -262.7 212.7 -284.2 206 -306ZM301.7 -15.3C315.2 -67.4 327.8 -119.7 339.7 -172.2C344.8 -194.7 348.4 -217.7 354.6 -240C358.5 -253.9 363.7 -267.3 369.7 -280.4C376.9 -296.1 385.4 -314.1 400.9 -323C415.9 -331.7 440.1 -329.9 447 -311.6C450.3 -302.9 448.8 -293 448 -284C446.5 -289.7 445.1 -295.5 442.7 -300.8C436.8 -313.9 422.4 -315.2 412.1 -306.3C400.9 -296.7 391.9 -268.3 386.4 -254.3C377.6 -231.4 370.9 -208 364.1 -184.5C356.3 -157.6 348.7 -130.7 340.9 -103.8C332 -73 321.1 -42.9 310.3 -12.7A4.5 4.5 0 0 1 301.7 -15.3Z' },
  { x: 468, path: 'M418 -172C421.7 -181.5 425.6 -196.4 434 -202.6C438.7 -206.1 444.5 -206.9 450.1 -205.4C466.3 -201.2 474.1 -183.2 477.1 -168.3C479 -158.8 479.5 -149 479.9 -139.4C480.3 -127.2 480.4 -115 479.8 -102.9C479 -86.8 477.6 -70.8 478 -54.7C478.2 -45.7 477.7 -28.1 481.6 -20.1C482.8 -17.5 485 -15.4 487.8 -14.5C491.8 -13.3 495.9 -15 499.2 -17.3C501.5 -18.9 503.6 -20.8 505.6 -22.7C509.9 -26.9 513.9 -31.5 518 -36C513 -23.8 508.8 -8.2 497.2 -0.4C491.7 3.4 485 4.9 478.3 4.2C458.1 2.2 447.7 -17.1 442.8 -34.6C436.3 -57.6 436.6 -80.9 437.3 -104.5C437.7 -118.4 438.1 -132.2 439.2 -146C440.2 -157.3 441.8 -168.7 441.1 -180C441.1 -180.9 441.1 -188.9 440.8 -189.2C436.4 -194 420.6 -174.9 418 -172Z' },
  { x: 466, path: 'M488 -296C485 -282.5 481.8 -269.4 476.8 -256.5C474.9 -251.4 472.9 -246.1 469.5 -241.7C463.8 -234.5 455.2 -229.4 448 -224C446.1 -232.5 442.7 -241.6 443.8 -250.4C445.4 -263.7 459.2 -277.9 469.8 -285.3C475.5 -289.3 481.9 -292.5 488 -296Z' },
  { x: 562, path: 'M564 -316C563.8 -296.8 563.4 -277.7 564 -258.5C564.6 -236.7 566.4 -214.9 566.7 -193C567.2 -158.7 565.8 -124.5 567.4 -90.2C567.8 -81.4 568.1 -72.6 568.4 -63.9C568.9 -48.2 568.7 -24.3 584.5 -15.3C595.1 -9.2 607.8 -23.3 614.8 -29.7C618.5 -33.2 622.2 -36.6 626 -40C618.5 -26.9 610.1 -6.6 597 1.5C588.9 6.5 579.2 7.1 570.1 4.6C539.6 -3.9 530.7 -35.6 527.1 -63.4C523 -96.2 523.7 -129.1 526.5 -162C529.1 -194.6 533.8 -226.7 542.9 -258.2C548.6 -278 556.4 -296.9 564 -316ZM498 -172C502.8 -183.7 506.5 -197.7 517.6 -205.1C534.4 -216.3 564.4 -209.7 583.9 -212C598.4 -213.8 610.2 -224.3 622 -232C613 -219.3 604.9 -204.7 590 -198.1C577.2 -192.5 561.5 -191.8 547.8 -192.6C540 -193 531.5 -195.1 523.8 -193C513.8 -190.3 505.2 -179.1 498 -172Z' },
  { x: 707, path: 'M754 -132C753.7 -146.5 754.7 -161.8 746.3 -174.3C735.7 -190 716.5 -193.2 701.8 -180.7C695 -174.9 690.4 -166.8 686.9 -158.8C673.5 -128.4 673.5 -77.3 686.5 -46.7C689.5 -39.5 693.8 -32.8 698.9 -26.9C714 -9.7 729.6 -12.5 747.4 -24.9C757.8 -32.2 765.8 -42.5 774 -52C768.3 -38.7 763.1 -24.9 753.5 -13.9C722.5 21.7 681.2 10.3 655.2 -24.3C630.4 -57.4 625.7 -105.4 639.3 -143.8C650.3 -175.2 677.2 -205.9 711.7 -210.5C720.2 -211.6 729 -211.1 737.1 -208.4C755.3 -202.3 771.1 -184 769.6 -164.1C768.7 -151.8 760.9 -141.7 754 -132Z' },
  { x: 848, path: 'M778 -332C769.1 -341.5 757.9 -351.7 758.4 -365.8C759.1 -387.5 779.5 -401.8 798.8 -388.5C827.8 -368.5 828.9 -319.7 831 -287.8C833 -258.4 832.2 -229 831.8 -199.6C831.4 -176.8 831.3 -154 831.3 -131.2C831.2 -110.3 831.3 -89.4 830.4 -68.5C829.5 -48.7 828.2 -27.9 820.9 -9.3C815.8 4 806.9 15 798 26C798.6 13 799.4 0 798.2 -13C797 -25.2 794.4 -37.3 792.5 -49.4C790.6 -61.5 789.5 -73.7 789.1 -85.9C787.9 -123.1 787.7 -160.6 789 -197.8C790 -225.5 792.3 -253.2 792.9 -281C793.2 -292.9 793.5 -304.8 793.9 -316.7C794.3 -329.3 795.1 -342.1 792.9 -354.5C791.8 -360.5 787.4 -375.2 781 -377.7C775.7 -379.9 769.7 -370.7 768.2 -366.8C763.5 -354.7 772.4 -342.2 778 -332ZM810 -96C813 -115 814.2 -134.8 820 -153.2C823.5 -164.5 829.1 -175 836.2 -184.5C856 -211.2 882.8 -220.5 911.7 -199.8C918.3 -195.1 923.8 -189 928.1 -182.1C942.9 -157.9 943.4 -113.6 940.3 -85.7C938.3 -68.7 934.6 -51.9 934.1 -34.7C933.8 -22.8 934.9 -10.9 934.5 0.9C933.9 22 927.7 44.6 914.6 61.3C900.7 78.9 882.5 79.8 862 82C872.8 77 885.7 72.6 893.2 62.9C901 52.8 902.2 38.4 902.7 26.1C903.3 9.2 898.7 -6.8 896.2 -23.3C894.1 -37.6 894.1 -51.8 895.2 -66.2C896 -76.8 897.2 -87.4 897.7 -98C898.2 -110.1 898.1 -122.4 897.8 -134.5C897.6 -146.6 897.7 -160.3 891.3 -171.1C887.4 -177.7 880 -185.7 871.6 -185.4C854.6 -184.9 834.5 -154.3 828 -140.5C821.2 -126 816.1 -110.8 810 -96ZM797.1 -242C788.5 -251.1 779.4 -259.8 771.5 -269.6C765.8 -276.7 761 -284.4 756 -292C764.5 -288.9 773.1 -286 781.3 -282.5C792.8 -277.5 803.8 -271.6 814.9 -266A15 15 0 0 1 797.1 -242Z' },
  { x: 985, path: 'M930 -362C921.5 -371.4 910.1 -381.6 908.5 -394.9C906.1 -416.2 926.2 -434 947.1 -427.6C954 -425.5 960.2 -421.5 965.7 -416.9C984.4 -401.3 991.9 -377.6 997.3 -354.7C1009.4 -303.1 1016.1 -250 1017.5 -197.1C1018.3 -166 1015.5 -135 1016 -104C1016.2 -93.3 1016.7 -82.5 1016.9 -71.8C1017 -61 1016.8 -50.1 1017.8 -39.3C1018.6 -31.1 1020.4 -19.9 1027.8 -14.8C1037.4 -8.1 1056.4 -33.8 1062 -40C1056.1 -27.6 1049.4 -7.1 1037.7 0.5C1025.7 8.3 1010.6 3.9 1000.3 -4.6C983.2 -18.8 978.8 -42.3 976.2 -63.1C974.1 -79.5 973 -96 973 -112.5C972.9 -135.6 974.6 -158.6 974.7 -181.6C974.7 -198.2 974 -214.8 973.2 -231.3C972.1 -256.8 970.5 -282.2 967.9 -307.5C966.7 -318.4 965.6 -329.4 964.6 -340.3C963 -358.4 962.2 -378.5 953.3 -394.9C945.9 -408.4 931.2 -422.7 919.8 -403.6C918.3 -401 917.2 -398.1 916.9 -395.1C915.7 -383.9 924.7 -371.4 930 -362ZM977.9 -231.6C969.3 -241.7 959.7 -251.4 952.4 -262.5C947.5 -269.9 944 -278.1 940 -286C959.7 -276.7 978.9 -266.8 998.1 -256.4A16 16 0 0 1 977.9 -231.6Z' },
  { x: 1106, path: 'M1054 -172C1057.7 -181.5 1061.5 -196.1 1069.8 -202.4C1074.4 -205.9 1080.1 -206.9 1085.7 -205.6C1103.2 -201.3 1110.9 -181.3 1113.6 -165.5C1119.9 -128.2 1113 -90.5 1114 -53C1114.3 -44.2 1112.8 -18.9 1123.2 -14.8C1135.1 -10.2 1150.8 -30.7 1158 -38C1151.8 -25.4 1146.5 -9.2 1134.6 -0.9C1129.2 2.8 1122.7 4.7 1116.2 4.4C1094.2 3.4 1083.4 -17.3 1078.4 -36.1C1072.2 -58.9 1072.7 -82 1073.3 -105.4C1073.7 -119.2 1074.1 -132.9 1075.3 -146.7C1076.3 -157.8 1077.8 -169 1077.1 -180.2C1077.1 -181.1 1077.1 -188.9 1076.7 -189.2C1072.2 -193.8 1056.6 -175 1054 -172Z' },
  { x: 1215, path: 'M1299 -171.7C1291.2 -177.7 1283.2 -184.8 1273.8 -188.3C1253.3 -195.9 1235.2 -181.4 1226.1 -164.1C1214.4 -141.7 1214 -115.6 1215.9 -91C1216.7 -80.1 1217.9 -69.2 1220.8 -58.6C1223.4 -48.9 1235.4 -23 1248.3 -25.4C1257.6 -27.2 1265.8 -40.2 1270.5 -47.6C1275.6 -55.5 1280.1 -63.9 1283.6 -72.8C1289.8 -88.4 1293.4 -104.9 1298.1 -121A4 4 0 0 1 1305.9 -119C1301.8 -98.3 1299.2 -76.8 1291.5 -56.9C1285 -40.6 1274.4 -18.5 1259.2 -8.8C1233.8 7.5 1201.8 -15.5 1188.3 -37.2C1166 -72.9 1165.1 -127 1185.7 -163.6C1201 -191 1231.2 -213.2 1263.9 -209.5C1282.2 -207.4 1295.5 -195.6 1309 -184.3A8 8 0 0 1 1299 -171.7ZM1334 -228C1329.2 -214.1 1323.2 -200.2 1321.1 -185.6C1318.5 -167.5 1321.6 -149 1322.4 -130.8C1322.9 -120.2 1323 -109.6 1323.4 -99C1324.5 -72.7 1325.7 -46.7 1325.1 -20.5C1324.7 -4.4 1324.1 11.8 1320.7 27.6C1314.4 57 1297.5 86.6 1273 104.6C1234.9 132.4 1171.7 129.1 1130.2 110.6C1111.6 102.2 1089.4 85.5 1083.2 65.1C1078.2 48.8 1089.5 27.8 1108 28.5C1118 28.9 1126.4 36.3 1134 42C1126.3 38.2 1117.2 32.5 1108.2 33.8C1094.4 35.8 1088.3 52.1 1094.1 63.9C1101.6 79 1117.8 90.3 1133 96.6C1168.2 111 1226.5 112.4 1254.9 83.2C1262 75.9 1267.2 67 1271.3 57.8C1285.5 26.3 1282.8 0.8 1282.6 -32.6C1282.5 -44.3 1282.5 -55.9 1282.1 -67.6C1280.7 -105.9 1277.7 -157.5 1297.8 -191.5C1306.7 -206.5 1320.8 -217 1334 -228ZM1312.8 31.1C1318.4 37.9 1326.3 50.5 1333 55.4C1336.9 58.3 1341.7 59.9 1346 62C1340.2 64.1 1334.5 67.1 1328.3 67.2C1316.2 67.3 1305.4 58.1 1295.2 52.9A14 14 0 0 1 1312.8 31.1Z' },
  { x: 1441, path: 'M1428 -390C1433.3 -398.9 1441.4 -409.4 1441.1 -420.2C1440.8 -428.1 1433.8 -439.3 1424.9 -438.9C1421.5 -438.8 1418.5 -436.7 1416.1 -434.5C1403.5 -423.4 1399 -406.1 1397 -390.1C1395.3 -376.8 1394.8 -363.3 1394.1 -349.9C1393.4 -337.1 1392.5 -324.4 1392 -311.6C1390.7 -283.1 1391.3 -254.6 1391.4 -226.2C1391.6 -191.5 1391.8 -156.8 1392.5 -122C1393.1 -88.4 1395.2 -40.3 1382.9 -9.1C1377.7 4.1 1368.8 15.1 1360 26C1360.6 13 1361.4 0.1 1360.2 -12.9C1359 -25 1356.5 -37.1 1354.6 -49.1C1352.9 -60.1 1351.7 -71.1 1351.2 -82.2C1349.1 -125.2 1348.2 -168.4 1348.6 -211.4C1349.1 -265.4 1351.7 -318.4 1361.3 -371.7C1366 -397.8 1372.9 -425.4 1394.1 -443.2C1399.5 -447.8 1405.8 -451.8 1412.7 -453.7C1433.4 -459.5 1453.1 -440.1 1449 -419.4C1446.7 -407.4 1436.1 -398.4 1428 -390ZM1372 -96C1377.8 -132.5 1377.9 -162.6 1404.2 -192C1410.7 -199.2 1418.4 -205.5 1427.6 -208.7C1448.3 -215.8 1471.8 -205.4 1485 -189.1C1490.2 -182.9 1493.9 -175.6 1496.4 -167.9C1505.9 -139.4 1503.5 -102.4 1497.7 -73.3C1495.5 -62.2 1489.8 -27 1497.1 -17.9C1507.9 -4.4 1527.6 -31 1534 -38C1528.4 -25.1 1523.6 -8.3 1511.2 -0.2C1505.6 3.4 1498.9 5 1492.3 4.3C1471.9 2.1 1461.3 -17.5 1457.1 -35.5C1454.8 -45.8 1454.1 -56.3 1454.6 -66.8C1455.2 -77.8 1457.2 -88.6 1458.2 -99.6C1459.3 -111.4 1459.3 -123.3 1459.3 -135.2C1459.2 -143.9 1459.1 -152.9 1457.1 -161.4C1456.1 -165.5 1454.5 -169.4 1452.1 -173C1436 -197 1418.5 -180.9 1404.8 -164.1C1398.8 -156.9 1394 -148.9 1390 -140.4C1383.2 -126 1378.1 -110.8 1372 -96ZM1362.4 -276.1C1370 -277.8 1378.1 -278.7 1385.4 -281.4C1398.5 -286.2 1412.3 -298.1 1424 -306C1415.8 -294 1408.5 -281.3 1399.2 -270C1392.7 -262 1385 -255.2 1377.6 -247.9A16 16 0 0 1 1362.4 -276.1Z' },
  { x: 1593, path: 'M1576 -316C1575.8 -296.8 1575.4 -277.6 1576 -258.4C1576.6 -236.5 1578.4 -214.7 1578.7 -192.8C1579.1 -162.4 1577.7 -131.9 1578.9 -101.5C1579.3 -91.7 1579.8 -81.9 1580 -72C1580.5 -55 1578.8 -34.2 1591 -20.5C1617.4 9.2 1662.7 -27.5 1667.7 -58C1669.2 -67.3 1664.9 -85.3 1652.2 -83.3C1646.1 -82.4 1640.8 -77.7 1636 -74C1640.8 -79.4 1646.3 -86.3 1654 -87.5C1669.7 -90.1 1677.2 -69.4 1676.4 -57C1675.8 -47.5 1672.2 -38.1 1667.6 -29.8C1647.2 7 1599.4 26 1564.5 -4.1C1540.3 -24.9 1538.4 -61 1536.7 -90.6C1535.3 -113.3 1536.4 -136.1 1538.2 -158.7C1540.9 -193.5 1545.8 -227.7 1555.7 -261.1C1561.3 -279.8 1568.8 -297.9 1576 -316ZM1510 -172C1514.1 -182.1 1517.7 -193.7 1525.9 -201.4C1529.4 -204.8 1533.7 -207.2 1538.4 -208.7C1545.1 -210.8 1552.3 -211.1 1559.3 -211.5C1574.1 -212.2 1595.2 -211.8 1609.1 -216.2C1627 -221.8 1643.7 -240 1658 -252C1644.6 -232.6 1633.3 -209.1 1610.1 -199.7C1595.3 -193.7 1577.7 -192.2 1561.8 -192.5C1553 -192.7 1543.2 -195.1 1534.6 -192.2C1524.7 -188.8 1517.2 -179.1 1510 -172Z' },
];

/** The flame of the app icon, cut into parts that can move on their own. */
const flameShapes = {
  left: 'M480 764C390 750 330 694 334 604C337 524 394 482 396 408C397 376 388 352 364 336C424 338 460 384 460 436C460 500 450 560 500 640Z',
  right: 'M550 764C630 745 680 702 692 610C700 540 700 466 664 414C672 442 668 466 654 484C636 516 600 560 540 640Z',
  body: 'M512 770C420 770 350 712 360 626C368 560 430 530 456 482C492 414 456 344 490 278C514 232 566 212 624 236C584 240 566 268 576 312C590 372 646 412 654 484C672 560 672 616 658 660C634 732 580 770 512 770Z',
  middle: 'M513 750C426 750 374 690 378 616C381 556 424 520 430 462C446 486 450 510 446 544C508 470 484 398 512 326C520 306 530 292 546 284C536 324 552 356 576 396C606 446 622 486 614 548C630 538 640 524 646 504C660 550 656 586 650 622C640 696 594 750 513 750Z',
  core: 'M514 730C454 730 418 692 422 640C426 590 474 572 494 520C502 500 506 480 504 458C546 502 566 540 574 586C584 580 590 572 594 562C608 594 612 616 608 646C602 698 566 730 514 730Z',
};

/** Sparks: start and size in hundredths of the title width, times in seconds. */
const sparks = [
  { x: -5.6, size: 0.72, sway: 1.6, rise: 15, time: 5.2, delay: -0.6 },
  { x: 4.6, size: 0.55, sway: -1.4, rise: 18, time: 6.1, delay: -2.3 },
  { x: 1.6, size: 0.9, sway: 1.2, rise: 17, time: 5.4, delay: -3.4 },
  { x: -2.8, size: 0.48, sway: -2, rise: 21, time: 6.8, delay: -4.9 },
  { x: 6.6, size: 0.66, sway: 1.5, rise: 14, time: 5.9, delay: -4.2 },
  { x: 2.8, size: 0.45, sway: 2.2, rise: 23, time: 7.4, delay: -1.1 },
  { x: -7, size: 0.42, sway: 1.1, rise: 18, time: 7.9, delay: -6.2 },
];

function svg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number>,
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  element.append(...children);
  return element;
}

function box(className: string, ...children: Element[]): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  element.append(...children);
  return element;
}

type Stops = readonly (readonly [offset: number, color: string, opacity?: number])[];

const stops = (list: Stops): SVGElement[] =>
  list.map(([offset, color, opacity = 1]) => svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));

/** Light that falls off around the flame, in the coordinates of the title. */
const flameLight = (id: string, radius: number, list: Stops): SVGElement =>
  svg('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: LIGHT.x, cy: LIGHT.y, r: radius }, ...stops(list));

const flameColor = (id: string, top: number, bottom: number, list: Stops): SVGElement =>
  svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: top, x2: 0, y2: bottom }, ...stops(list));

/** Shows only the edges that face the flame: every letter minus a copy of itself pushed away from it. */
function createEdgeMask(id: string): SVGElement {
  const cutouts = letters.map(({ x, path }) => {
    const angle = Math.atan2(LETTER_MIDDLE - LIGHT.y, x - LIGHT.x);
    return svg('path', {
      d: path,
      transform: `translate(${(Math.cos(angle) * EDGE).toFixed(1)} ${(Math.sin(angle) * EDGE).toFixed(1)})`,
    });
  });
  return svg(
    'mask',
    { id, maskUnits: 'userSpaceOnUse', ...TITLE_AREA },
    svg('use', { href: '#loading-word', fill: '#fff' }),
    svg('g', { fill: '#000' }, ...cutouts),
  );
}

function createTitle(): HTMLElement {
  const light = (fill: string): SVGElement => svg('use', { href: '#loading-word', fill });
  const edge = (fill: string): SVGElement => svg('rect', { ...TITLE_AREA, fill, mask: 'url(#loading-edge)' });

  const word = svg(
    'svg',
    { viewBox: TITLE_BOX, role: 'img', 'aria-label': 'Witchlight' },
    svg(
      'defs',
      {},
      svg('g', { id: 'loading-word' }, ...letters.map(({ path }) => svg('path', { d: path }))),
      createEdgeMask('loading-edge'),
      flameLight('loading-letters', 1150, [[0, '#4fd9ab'], [0.3, '#2fa98d'], [0.65, '#22887f'], [1, '#237880']]),
      flameLight('loading-edges', 1150, [[0, '#e6fff2'], [0.3, '#a5ffdb'], [0.7, '#62d9b9'], [1, '#43aa9d']]),
    ),
    light('url(#loading-letters)'),
    edge('url(#loading-edges)'),
  );
  // The same word in brighter light. Its opacity follows the breathing of the flame.
  const glow = svg(
    'svg',
    { viewBox: TITLE_BOX, class: 'loading-title-lit', 'aria-hidden': 'true' },
    svg(
      'defs',
      {},
      flameLight('loading-lit', 760, [[0, '#c9ffe6', 0.9], [0.35, '#7dffcf', 0.5], [1, '#59f2b4', 0]]),
      flameLight('loading-lit-edges', 1100, [[0, '#fff6d2'], [0.35, '#e2fff2', 0.9], [1, '#a5ffdb', 0.25]]),
    ),
    light('url(#loading-lit)'),
    edge('url(#loading-lit-edges)'),
  );

  const title = document.createElement('h1');
  title.className = 'loading-title';
  title.append(word, glow);
  return title;
}

function createFlame(): HTMLElement {
  const layer = (name: string, ...children: SVGElement[]): SVGElement =>
    svg('svg', { viewBox: FLAME_BOX, class: `loading-${name}` }, ...children);
  const { left, right, body, middle, core } = flameShapes;

  const flame = box(
    'loading-breath',
    layer(
      'bloom',
      svg(
        'defs',
        {},
        svg(
          'filter',
          { id: 'loading-blur', x: '-60%', y: '-60%', width: '220%', height: '220%' },
          svg('feGaussianBlur', { stdDeviation: 40 }),
        ),
        flameColor('loading-outer', 226, 762, [[0, '#7dffd2'], [0.5, '#35e6b4'], [1, '#12b5a0']]),
        flameColor('loading-middle', 330, 744, [[0, '#d6ffe9'], [1, '#8dffcf']]),
        flameColor('loading-core', 480, 728, [[0, '#ffffff'], [1, '#ffe7a6']]),
      ),
      svg('path', { d: body + left + right, fill: '#59f2b4', filter: 'url(#loading-blur)' }),
    ),
    layer('tongue-left', svg('path', { d: left, fill: 'url(#loading-outer)' })),
    layer('tongue-right', svg('path', { d: right, fill: 'url(#loading-outer)' })),
    layer('body', svg('path', { d: body, fill: 'url(#loading-outer)' })),
    layer('middle', svg('path', { d: middle, fill: 'url(#loading-middle)' })),
    layer('core', svg('path', { d: core, fill: 'url(#loading-core)' })),
  );
  return box('loading-flame', box('loading-drift-x', box('loading-drift-y', flame)));
}

function createSparks(): HTMLElement {
  return box(
    'loading-sparks',
    ...sparks.map(({ x, size, sway, rise, time, delay }) => {
      const spark = box('loading-spark', box('loading-ember'));
      const lengths = { x, size, sway, rise: -rise };
      for (const [key, value] of Object.entries(lengths)) spark.style.setProperty(`--${key}`, `${value}em`);
      for (const [key, value] of Object.entries({ time, delay })) spark.style.setProperty(`--${key}`, `${value}s`);
      return spark;
    }),
  );
}

/**
 * Covers the window while the game starts. Everything that moves runs in CSS on
 * transform and opacity only, so it stays smooth while the main thread is busy.
 */
export function showLoading(): LoadingScreen {
  // The halo lies behind the letters, the flame in front of them.
  const picture = box('loading-picture', createSparks(), createFlame());
  picture.setAttribute('aria-hidden', 'true');
  const status = document.createElement('p');
  status.className = 'loading-status';
  status.setAttribute('role', 'status');

  const stage = box('loading-stage', box('loading-light', box('loading-halo')), createTitle(), picture);
  const screen = box('loading', stage, status);
  document.body.append(screen);
  // Screen readers announce a status only when its text changes after it is on the page.
  setTimeout(() => (status.textContent = 'Witchlight is loading'), 100);

  let finished: Promise<void> | undefined;
  const leave = async (): Promise<void> => {
    screen.classList.add('is-leaving');
    const fade = Promise.all(screen.getAnimations().map((animation) => animation.finished));
    // A minimised window draws nothing, so its fade might never end by itself.
    await Promise.race([fade, new Promise((resolve) => setTimeout(resolve, 4000))]);
    screen.remove();
  };
  return { finish: () => (finished ??= leave()) };
}
